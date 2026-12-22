# Builds the diary's static files. Used by update.sh, with the diary repository as context.
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_TELEMETRY_DISABLED=1
# Shown as the build number in the app's settings
ARG BUILD_COMMIT
ENV BUILD_COMMIT=$BUILD_COMMIT
RUN npm run build

FROM scratch
COPY --from=build /app/out /
