# Put the diary and the backend on one server

For a server with Ubuntu 22.04 or later, NGINX, dehydrated and Docker. The result:

| Address                   | What answers                                        |
| ------------------------- | --------------------------------------------------- |
| https://diary.uronext.app | NGINX, with the diary's files from `/srv/uronext`   |
| https://api.uronext.app   | NGINX, passing on to the backend's Docker container |

Both apps are built in Docker. The Node.js on the server is not used and can stay as it is.

**Never change the diary's address once patients use it.** Their entries are stored in the browser under that address and would stay behind.

Run the commands in one SSH session, in this order.

## 1. Cloudflare

Under DNS, add two `A` records, `diary` and `api`, with the server's IPv4 address. Leave both **Proxied** (orange cloud), so that the records don't show the server's address.

Then check these settings:

| Setting                                     | Value                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| SSL/TLS > Edge Certificates                 | Always Use HTTPS stays **off** until step 6                                                       |
| Caching > Configuration > Browser Cache TTL | **Respect Existing Headers**, or browsers may keep old files                                      |
| Security > Settings > Bot Fight Mode        | **Off**. It can block the app's calls to the backend, and Cloudflare offers no exception for them |

These settings apply to every address of uronext.app.

Being proxied means that Cloudflare handles the traffic unencrypted: visitors' addresses and, for reminders, push addresses and times. Diary entries are not affected, because they never leave the device. Name Cloudflare in the privacy policy.

## 2. Check the server

```sh
nginx -v; dehydrated --version; docker buildx version
sudo ss -ltnp | grep ':3001 '     # should print nothing
```

If port 3001 is taken, change the first `3001` in `127.0.0.1:3001:3001` and the one in the health check in `update.sh`, and the one in `nginx/api.uronext.app.conf`. Ports 80 and 443 have to be open in the firewall, at least for Cloudflare.

## 3. Get these files

```sh
sudo git clone https://github.com/alevon733/uronext-backend.git /opt/uronext
cp -r /opt/uronext/deploy/nginx ~/uronext-nginx
```

Put the folders that your dehydrated uses into the copies:

```sh
eval "$(sudo dehydrated --env | grep -E '^declare -- (CERTDIR|WELLKNOWN|DOMAINS_TXT)=')"
echo "$CERTDIR | $WELLKNOWN | $DOMAINS_TXT"     # three paths
sed -i "s#/var/lib/dehydrated/certs#$CERTDIR#; s#/var/lib/dehydrated/acme-challenges#$WELLKNOWN#" ~/uronext-nginx/*.conf
```

## 4. Certificates

```sh
sudo mkdir -p "$WELLKNOWN"
sudo cp ~/uronext-nginx/uronext-http.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx

# Both lines should print "ok"
echo ok | sudo tee "$WELLKNOWN/test" >/dev/null
curl http://diary.uronext.app/.well-known/acme-challenge/test
curl http://api.uronext.app/.well-known/acme-challenge/test
sudo rm "$WELLKNOWN/test"

printf '\ndiary.uronext.app\napi.uronext.app\n' | sudo tee -a "$DOMAINS_TXT"
sudo dehydrated --register --accept-terms     # does nothing if you are registered
sudo dehydrated --cron
```

## 5. Install both apps

```sh
sudo /opt/uronext/deploy/update.sh
```

This takes a few minutes. It ends by asking for the database, because it has just made the settings file `/etc/uronext/backend.env`.

In MongoDB Atlas:

1. Under Database Access, add a user who may only read and write the database `uronext`. Use a long password of letters and digits: other characters have to be encoded in the connection string.
2. Under Network Access, allow only this server's IP address.
3. Copy the connection string from Connect > Drivers.

Then add it to the settings and start the backend:

```sh
sudo nano /etc/uronext/backend.env
sudo /opt/uronext/deploy/update.sh
```

Atlas leaves the database name out. Add `uronext` before the question mark, or the backend is refused: `…mongodb.net/uronext?…`

Keep a copy of the settings file in a password manager. Its VAPID keys can't be replaced without every patient turning reminders on again. Never put its contents into a chat or into GitHub.

## 6. Switch the addresses on

```sh
sudo cp ~/uronext-nginx/diary.uronext.app.conf ~/uronext-nginx/api.uronext.app.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx

curl https://api.uronext.app/health           # {"status":"ok"}
curl -I https://diary.uronext.app/diary       # HTTP/2 200
```

In Cloudflare, set SSL/TLS > Overview to **Full (strict)**, so that Cloudflare checks the server's certificate. Any other site under uronext.app on a server then needs a valid certificate too. Always Use HTTPS may now be on; renewals work either way. Run the two checks again.

Then open https://diary.uronext.app on a phone, turn a reminder on and wait for it.

### Optional: let only Cloudflare in

The records no longer show the server's address, but someone who finds it can still reach the server directly. The firewall can prevent that, **if every website on this server is proxied by Cloudflare**. Any other site would stop working.

With ufw, allow Cloudflare first, then remove the rules that open ports 80 and 443 for everyone. Don't touch the rule for SSH.

```sh
for ip in $(curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6); do
  sudo ufw allow proto tcp from "$ip" to any port 80,443
done
sudo ufw status numbered     # then: sudo ufw delete NUMBER
```

The backend's port 3001 needs no rule. Docker opens it for this server only.

## 7. Renew certificates by themselves

See whether the server already does this daily:

```sh
sudo grep -rs dehydrated /etc/cron* /var/spool/cron; systemctl list-timers | grep dehydrated
```

NGINX has to reload afterwards, or it keeps the old certificate. If nothing is set up yet:

```sh
echo "23 4 * * * root $(command -v dehydrated) --cron >/dev/null; systemctl reload nginx" | sudo tee /etc/cron.d/uronext-certificates
```

## Later

Install the newest version of both apps:

```sh
sudo git -C /opt/uronext pull && sudo /opt/uronext/deploy/update.sh
```

A version that fails to build is not installed. A backend that doesn't start is replaced by the previous one.

After changing `/etc/uronext/backend.env`, run `update.sh` again. To see the backend's messages, run `sudo docker logs --tail 50 uronext-backend`.
