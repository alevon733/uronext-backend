# API

JSON over HTTPS. Browsers may call it from `https://uronext.app`, its subdomains, and the origins in `CORS_ORIGINS`.

| Status | Meaning                                                            |
| ------ | ------------------------------------------------------------------ |
| 400    | Something in the request is not valid; `message` says what         |
| 401    | The admin token is missing or wrong                                |
| 404    | Not filled in yet                                                  |
| 429    | More than 60 requests in a minute to one endpoint from one address |

The apps must keep working without this server, and try again later.

## Reminders

### `GET /v1/push/key`

`{ "publicKey": "…" }`, the `applicationServerKey` for `pushManager.subscribe`.

### `PUT /v1/reminders/:id`

Creates or completely replaces the reminders of one device. Returns 204.

```json
{
  "subscription": {
    "endpoint": "https://…",
    "keys": { "p256dh": "…", "auth": "…" }
  },
  "language": "de",
  "timeZone": "Europe/Vienna",
  "reminders": [
    { "time": "07:30" },
    { "time": "13:00", "from": "2026-12-23", "until": "2026-12-25" }
  ]
}
```

- `:id` is made once by the app with `crypto.randomUUID()` and kept on the device. Whoever knows it can change the reminders, so it must not be shown or logged.
- `subscription` is `PushSubscription.toJSON()`.
- `language` is `en`, `de`, `es`, `fr`, `ca` or `ru`.
- `reminders` has 1 to 24 entries in local time. `from` and `until` are optional local dates, both included. After the last reminder, the server deletes the device.
- Any other field is refused, so that diary data cannot end up here by mistake.

It is safe to repeat. Send it when reminders are turned on, when the times, language or time zone change, on `pushsubscriptionchange`, and each time the app opens with reminders on. The last one repairs a subscription that the server deleted because the browser's push service reported it as gone.

### `DELETE /v1/reminders/:id`

Deletes everything stored about the device. Returns 204, also when there was nothing.

### The push message

```json
{ "title": "Zeit für Ihre Erinnerung", "lang": "de", "time": "07:30" }
```

The title is the same for every reminder, because it can appear on a locked screen. The server does not know what a reminder is for. The app can look up `time` on the device to decide which page to open.

## Doctor's profile

### `GET /v1/doctor?lang=de`

```json
{
  "name": "Dr. Example",
  "speciality": "Facharzt für Urologie",
  "phone": "+43 1 0000000",
  "email": "practice@example.com",
  "website": "https://uronext.app",
  "practices": [
    {
      "name": "Vienna",
      "address": "Example Street 1\n1010 Vienna",
      "phone": null
    }
  ],
  "photoUrl": "https://api.uronext.app/v1/doctor/photo?v=0123456789abcdef"
}
```

Everything except `name` can be `null`; `practices` can be empty. `speciality` is in English when there is no translation or `lang` is unknown.

### `PUT /v1/doctor`

Replaces the profile. Needs `Authorization: Bearer <ADMIN_TOKEN>`. Only `name` is required.

```json
{
  "name": "Dr. Example",
  "speciality": { "en": "Urologist", "de": "Facharzt für Urologie" },
  "phone": "+43 1 0000000",
  "email": "practice@example.com",
  "website": "https://uronext.app",
  "practices": [
    { "name": "Vienna", "address": "Example Street 1\n1010 Vienna" }
  ]
}
```

### `PUT /v1/doctor/photo`

The body is a JPEG, PNG or WebP file of up to 10 MB. Needs the admin token. The photo is resized to at most 800 × 800 pixels, and hidden data such as the place it was taken is removed.

## `GET /health`

200 when the server and its database work, otherwise 503.
