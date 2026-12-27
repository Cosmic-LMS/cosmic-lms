---
title: "Troubleshooting"
description: "Fixes for the most common self-hosting problems."
sidebar:
  order: 7
---

## "Missing required environment variable"

The API validates its configuration at start. Make sure `DATABASE_URL`, `JWT_SECRET`, `PORT` and `ALLOWED_ORIGINS` are set (see [environment variables](/self-hosting/environment-variables/)), and `ENCRYPTION_KEY` for any feature that stores credentials.

## "JWT_SECRET must be changed from the example value" or "must be at least 32 characters"

```bash
openssl rand -base64 32
```

Use the output as `JWT_SECRET`.

## Everyone is signed out after a restart

`JWT_SECRET` changed. This happens when it was auto-generated and the `cosmic_secrets` volume was deleted, for example with `docker compose down -v`. Set `JWT_SECRET` explicitly.

## Signing in does nothing, or pages stay empty after sign-in

The browser does not send the sign-in cookie. The usual reasons:

- You open the site by IP address or from another device over plain HTTP. Browsers drop secure cookies there. Use HTTPS, or for a closed test network set `COOKIE_SECURE=false` on `web`, set `NEXT_PUBLIC_API_URL` and `ALLOWED_ORIGINS` to that address, and rebuild.
- The site and the API have different host names and `COOKIE_DOMAIN` is not set. See [why two names](/self-hosting/reverse-proxy-tls/#why-two-names).

## Database connection refused

- Check PostgreSQL is running and accepting connections.
- Check the `DATABASE_URL` format `postgresql://user:password@host:5432/dbname`.
- In Docker the `api` service waits for a healthy `postgres`. A slow start can cause early failures, and the container restarts on its own.
- The setup screen shows **Database connection error** when the API cannot reach the database.

## Uploads fail with "Storage not configured"

Configure S3-compatible storage in **Settings → School → General → Storage**. Community does not support local file storage.

## Emails are not sent

- Configure SMTP in **General → Email**.
- Verify `ENCRYPTION_KEY` is set.
- Use **Send test email**.
- If email is not needed, verification is skipped automatically.

## Login works but pages show errors, or the browser cannot reach the API

- Check `NEXT_PUBLIC_API_URL`. It is built into the web image, so after a change run `docker compose ... up --build`.
- Check `ALLOWED_ORIGINS` contains the exact origin of the web app, including the scheme.
- Behind HTTPS, set `COOKIE_SECURE=true`. With subdomains set `COOKIE_DOMAIN`.

## Telegram messages do not arrive

- Make sure the bot token was saved and `ENCRYPTION_KEY` is set.
- Telegram must reach your API over HTTPS. Check `X-Forwarded-*` headers or set `TELEGRAM_WEBHOOK_BASE_URL`.
- If your network blocks `api.telegram.org`, use `TELEGRAM_API_URL`.

## Port conflicts

Change the `ports:` mapping, for example `"8080:3000"`, and update `NEXT_PUBLIC_API_URL`, `ALLOWED_ORIGINS` and `APP_URL`.

## Checking health

`GET /health` is liveness (no database). `GET /health/ready` checks the database. Point container health checks at `/health`, not `/ready`, so a short database outage does not restart every container.

## Getting help

Open an issue on [GitHub](https://github.com/Cosmic-LMS/cosmic-lms/issues) or email [contact@cosmiclms.app](mailto:contact@cosmiclms.app). For vulnerabilities see the [security policy](/legal/security/).
