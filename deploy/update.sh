#!/usr/bin/env bash
# Installs or updates the diary and the backend from their main branches.
# Run as root. Everything is built in Docker, so the server's own Node.js doesn't matter.
set -euo pipefail
# Also stop on errors inside $(...), so that a failed build is never installed
shopt -s inherit_errexit
umask 022

here=$(cd "$(dirname "$0")" && pwd)
base=/srv/uronext
settings=/etc/uronext/backend.env
github=https://github.com/alevon733
api=https://api.uronext.app

fail() { echo "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || fail 'Run this with sudo.'
for tool in git curl docker; do
  command -v "$tool" >/dev/null || fail "$tool is missing."
done
docker info >/dev/null || fail 'Docker is not running.'
docker buildx version >/dev/null 2>&1 || fail 'The Docker build tool is missing. Install docker-buildx-plugin.'

newest() {
  local commit
  commit=$(git ls-remote "$github/$1.git" refs/heads/main | cut -f1)
  [ -n "$commit" ] || fail "Can't read $1 from GitHub."
  echo "$commit"
}

start_backend() {
  docker rm --force uronext-backend >/dev/null 2>&1 || true
  # Reachable from this server only: NGINX passes requests on.
  docker run --detach --name uronext-backend --restart unless-stopped \
    --env-file "$settings" --publish 127.0.0.1:3001:3001 \
    --read-only --cap-drop ALL --security-opt no-new-privileges \
    --log-opt max-size=10m --log-opt max-file=3 \
    "$1" >/dev/null
}

healthy() {
  for _ in $(seq 20); do
    curl -fsS --max-time 5 http://127.0.0.1:3001/health >/dev/null 2>&1 && return
    sleep 2
  done
  return 1
}

# The diary: static files in a folder of their own for each version
commit=$(newest uronext-bladder-diary)
diary=$base/releases/diary-${commit::12}
install -d "$base/releases"
if [ ! -d "$diary" ]; then
  echo "Building the diary, version ${commit::12}"
  rm -rf "$diary.new"
  docker build --build-arg "NEXT_PUBLIC_API_URL=$api" \
    --build-arg "BUILD_COMMIT=$commit" --output "$diary.new" \
    --file - "$github/uronext-bladder-diary.git#$commit" <"$here/diary.Dockerfile"
  chmod -R a+rX "$diary.new"
  mv "$diary.new" "$diary"
fi
touch "$diary"
# Switches in one step, so that visitors never see a half-copied version.
ln -sfn "$diary" "$base/diary.next"
mv -T "$base/diary.next" "$base/diary"
# Keeps the three newest versions.
ls -dt "$base"/releases/diary-* | tail -n +4 | xargs -r rm -rf
echo 'The diary is installed.'

# The backend: a container
commit=$(newest uronext-backend)
image=uronext-backend:${commit::12}
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "Building the backend, version ${commit::12}"
  docker build --tag "$image" "$github/uronext-backend.git#$commit"
fi

if [ ! -e "$settings" ]; then
  install -d -m 700 "$(dirname "$settings")"
  keys=$(docker run --rm --interactive --network none "$image" \
    node --input-type=module - <"$here/../scripts/generate-keys.mjs")
  (umask 077 && { cat "$here/backend.env.example"; echo "$keys"; } >"$settings")
fi
if ! grep -Eq '^MONGODB_URI=.+' "$settings"; then
  echo "Now fill in MONGODB_URI in $settings, then run this again to start the backend."
  exit
fi

previous=$(docker inspect --format '{{.Config.Image}}' uronext-backend 2>/dev/null || true)
start_backend "$image" || true
if healthy; then
  # Keeps this version and the one before it.
  docker image ls --format '{{.Repository}}:{{.Tag}}' uronext-backend |
    { grep -vxF -e "$image" -e "${previous:-$image}" || true; } | xargs -r docker image rm >/dev/null
  echo 'The backend is running.'
  exit
fi

echo 'The backend does not answer. Its last messages:' >&2
docker logs --tail 30 uronext-backend >&2 || true
if [ -n "$previous" ] && [ "$previous" != "$image" ]; then
  start_backend "$previous"
  echo 'Went back to the previous version of the backend.' >&2
fi
exit 1
