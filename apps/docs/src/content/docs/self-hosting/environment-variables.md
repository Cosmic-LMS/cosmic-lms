---
title: "Environment variables"
description: "Reference of every environment variable read by the Community API and web app."
sidebar:
  order: 2
---

This reference follows `apps/api/.env.example`, the validation code in `apps/api/src/config/env.ts` and the places where the API and web app read `process.env`.

## API (`apps/api`)

The API refuses to start if a **required** variable is missing or invalid.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | | PostgreSQL connection string: `postgresql://user:password@host:5432/dbname` |
| `JWT_SECRET` | Yes | The Docker image generates one and keeps it in the `cosmic_secrets` volume | Secret for signing tokens. At least **32 characters** and not a placeholder such as `change-me...`. Generate with `openssl rand -base64 32` |
| `PORT` | Yes | | Port the API listens on, an integer, for example `5001` |
| `ALLOWED_ORIGINS` | Yes | | Comma-separated list of allowed CORS origins, for example `http://localhost:3000`. Entries like `*.example.com` match any subdomain |
| `NODE_ENV` | No | `development` | Use `production` for deployments |
| `ENCRYPTION_KEY` | No, but needed for credentials | | 32-byte key as **64 hex characters** (`openssl rand -hex 32`) or base64. Encrypts SMTP, S3, bot and external database credentials. Without it those features cannot store or read credentials |
| `APP_URL` | No | `http://localhost:3000` | Public URL of the web app, used in email links. A missing scheme is added (`https` unless it contains `localhost`) |
| `OAUTH_REDIRECT_URIS` | No | | Comma-separated extra Google OAuth callback URLs for sibling sites that run sign-in themselves. Each must also be registered in Google Cloud Console |
| `API_PUBLIC_URL` | No | | Public URL of the API, for example `https://api.example.com`. Needed so a provisioned video library knows where to send encoding events |
| `SUPPORT_MEDIA_RETENTION_DAYS` | No | `30` | How long support chat attachments are kept, in days |
| `TELEGRAM_API_URL` | No | Telegram's own API | Override the Bot API base URL, to route through an egress relay if `api.telegram.org` is blocked |
| `TELEGRAM_RELAY_KEY` | No | | Shared secret sent to that relay as the `x-relay-key` header |
| `TELEGRAM_WEBHOOK_BASE_URL` | No | Derived from the request | Full public prefix Telegram delivers webhooks to. Use it when Telegram cannot reach the API host directly |
| `TELEGRAM_HOMEWORK_WIDGETS` | No | on | Set to `off` to fall back to plain-text homework cards in Telegram |
| `SHUTDOWN_TIMEOUT_MS` | No | `8000` | How long the API drains requests on SIGTERM. Keep it below your platform's grace period (the compose file allows 15 s) |
| `BUILD_ID` | No | `unknown` | Reported by `GET /health` to identify the running image |
| `TRUSTED_PROXY_HOPS` | No | `1` | How many trusted proxies stand in front of the API and add to `X-Forwarded-For`. `1` is one reverse proxy, `2` is a CDN and a proxy, `0` is an API open directly to the internet. Used to find the client address for rate limits. The web app reads it too |
| `TRUSTED_CLIENT_IP_HEADER` | No | | A header with the client address that your edge always overwrites, for example `cf-connecting-ip`. It takes precedence over `X-Forwarded-For`. Set it only if clients cannot bypass that edge. The web app reads it too |
| `SMTP_TLS_REJECT_UNAUTHORIZED` | No | `true` | Set to `false` only if your own mail server uses a self-signed certificate |
| `CLOUD_EDITION` | No | `false` | Cloud only. Leave unset in Community. It has no effect without the Cloud module |
| `TEST_DATABASE_URL` | Tests only | | Used instead of `DATABASE_URL` when `NODE_ENV=test` |

:::caution
Every feature that stores a credential (SMTP, storage, Telegram and support bots, VK, external databases) needs `ENCRYPTION_KEY`. The default compose file does not set it, so add it before you configure them. See [Docker deployment](/self-hosting/docker/#prepare-for-production).
:::

## Web (`apps/web`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | Yes | | Public API URL, reachable from the browser. **Inlined at build time** for browser code. The compose file passes it as a build argument, so a new value needs `--build` |
| `API_URL_INTERNAL` | No | `NEXT_PUBLIC_API_URL` | API URL for server-side requests, for example `http://api:5001` inside Docker |
| `NEXT_PUBLIC_CLOUD_EDITION` | No | `false` | Must be `false` for Community |
| `COOKIE_DOMAIN` | When the site and the API have different host names | | The shared parent domain, for example `.example.com`. See [why two names](/self-hosting/reverse-proxy-tls/#why-two-names) |
| `NEXT_PUBLIC_COOKIE_DOMAIN` | No | | Browser-side counterpart of the cookie domain, used when API and web are on different subdomains |
| `COOKIE_SECURE` | No | `true` when `NODE_ENV=production` | `true` behind HTTPS, `false` for local HTTP |
| `CSRF_TRUSTED_ORIGINS` | No | | Comma-separated extra origins that may send changes to the web app's own `/api/*` routes. By default only the site itself may |
| `CSP_FRAME_ANCESTORS` | No | The site itself and Yandex Metrika | Which sites may show Cosmic LMS in a frame. Read at build time |
| `IMAGE_PROXY_ALLOWED_DOMAINS` | No | | Comma-separated extra domains the image proxy may fetch from |
| `DEMO_ENABLED` | No | `false` | Offers a guided demo at `/demo` running on fixtures. Leave off for a real school |
| `NEXT_PUBLIC_LANDING_URL` | No | | Where *leave demo* redirects, if the demo is on |

## Docker compose defaults

`docker-compose.community.yml` sets: for `postgres`, user/password/database `cosmiclms`; for `api`, `DATABASE_URL`, `PORT=5001`, `ALLOWED_ORIGINS=http://localhost:3000`, `APP_URL=http://localhost:3000`, `NODE_ENV=production`; for `web`, `NEXT_PUBLIC_API_URL=http://localhost:5001`, `API_URL_INTERNAL=http://api:5001`, `NEXT_PUBLIC_CLOUD_EDITION=false`.
