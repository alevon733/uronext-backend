# UroNext backend

The shared server for the UroNext apps. It does two things:

- sends reminders to patients' devices at the times they chose
- holds the doctor's name, contact data and photo

**Diary data never comes here.** For a reminder, the server stores a random id, the browser's push address and encryption keys, the times and dates, the language and the time zone. It does not know what a reminder is for.

The calls that the apps make are described in [docs/api.md](docs/api.md).

## Run it on your computer

You need Node.js 22.12 or later and a MongoDB database.

```sh
npm install
cp .env.example .env
npm run keys        # paste the three lines into .env
npm run dev
```

`npm test` downloads a temporary MongoDB. To use a running one instead, set `TEST_MONGODB_URI`; each run makes its own database and deletes it.

## Put it online

To run it together with the diary on one Linux server with NGINX and Let's Encrypt, follow [deploy/README.md](deploy/README.md). On a container host, use the `Dockerfile`. In both cases it needs:

- **A host that keeps it running all the time**, because it checks every 10 seconds for reminders to send. A platform that stops idle servers, or serverless functions, will miss them.
- **The settings in `.env.example`** as environment variables. Set `TRUST_PROXY` to match the host; if it is wrong, all patients count as one address for the request limit.
- **A health check** on `/health`.

Choose EU regions for the host and the database: a push address and reminder times that belong to a urology app may count as health data.

More than one copy can run at once. Each reminder is still sent only once.

## Fill in the doctor's profile

```sh
curl -X PUT "$API/v1/doctor" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' -d @doctor.json
curl -X PUT "$API/v1/doctor/photo" -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: image/jpeg' --data-binary @photo.jpg
```

## Good to know

- Losing the VAPID keys means that every patient has to turn reminders on again.
- A reminder reaches a phone that is offline up to 30 minutes late, or not at all. After server downtime, reminders more than 10 minutes old are skipped.
- `src/reminders/reminder-request.ts` lists the browsers' push services. A new one has to be added there.
