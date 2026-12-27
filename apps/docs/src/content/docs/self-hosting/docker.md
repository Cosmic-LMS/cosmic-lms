---
title: "Docker deployment"
description: "Install Cosmic LMS Community Edition with Docker Compose: a trial on your computer, then a production server with a domain and HTTPS."
sidebar:
  order: 1
---

## Requirements

- **Docker** 20+ with Docker Compose, and **git**
- For production: a server, two DNS names that point to it (one for the site, one for the API) and a reverse proxy that issues HTTPS certificates
- Optional: an S3-compatible bucket for uploads and an SMTP server for email. Both are configured later in the admin panel

You can also run from source with **Bun** 1.3+ and **PostgreSQL** 16+, see [Contributing](/developers/contributing/).

## Try it on your computer

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms/docker
docker compose -f docker-compose.community.yml up --build
```

Open <http://localhost:3000> and complete the setup screen: school name, then the first staff account, which becomes the **admin**.

This variant works only in a browser on the same computer. To open the site from another device, follow the production steps below.

To stop it press `Ctrl+C`. To delete it together with its data run `docker compose -f docker-compose.community.yml down -v`.

## Prepare for production

The examples use `learn.example.com` for the site and `api.example.com` for the API. Both names must share a parent domain (`example.com` here), because the browser sends the sign-in cookie to both.

Do these steps **before the first start**. The database password is set only when the database is created.

### 1. Create the settings file

In the `docker` folder create a file named `.env`:

```bash
POSTGRES_PASSWORD=<openssl rand -hex 24>
JWT_SECRET=<openssl rand -base64 32>
ENCRYPTION_KEY=<openssl rand -hex 32>
APP_URL=https://learn.example.com
NEXT_PUBLIC_API_URL=https://api.example.com
COOKIE_DOMAIN=.example.com
```

Replace each `<...>` with the output of that command. Keep a copy of this file in a safe place, and never commit it to git.

| Variable | Why it matters |
|----------|----------------|
| `POSTGRES_PASSWORD` | Replaces the well-known default password. Use letters and digits only, because the value becomes part of a connection URL |
| `JWT_SECRET` | Signs user sessions. At least 32 characters |
| `ENCRYPTION_KEY` | Encrypts the SMTP, storage and bot credentials that you enter in the admin panel. Without it they cannot be saved. If you lose or change it, saved credentials can no longer be read |
| `APP_URL` | Address of the site. Used in emails and as the allowed origin of the API |
| `NEXT_PUBLIC_API_URL` | Address of the API as the browser sees it. It is built into the web image, so a change needs a rebuild |
| `COOKIE_DOMAIN` | The shared parent domain, with a leading dot |

### 2. Add the production overrides

In the same folder create `docker-compose.production.yml`:

```yaml
services:
  postgres:
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set it in .env}
  api:
    environment:
      DATABASE_URL: postgresql://cosmiclms:${POSTGRES_PASSWORD}@postgres:5432/cosmiclms
      ENCRYPTION_KEY: ${ENCRYPTION_KEY:?set it in .env}
      ALLOWED_ORIGINS: ${APP_URL:?set it in .env}
      APP_URL: ${APP_URL}
  web:
    environment:
      COOKIE_SECURE: "true"
      COOKIE_DOMAIN: ${COOKIE_DOMAIN:?set it in .env}
```

`JWT_SECRET` and `NEXT_PUBLIC_API_URL` are already read from `.env` by the main compose file.

### 3. Set up the reverse proxy

Point both names at the server and forward `learn.example.com` to port `3000` and `api.example.com` to port `5001`. There is a ready Caddy example in [Reverse proxy and TLS](/self-hosting/reverse-proxy-tls/).

Close ports `3000` and `5001` to the outside in the firewall of your hosting provider. Docker publishes ports past the usual `ufw` rules on the server itself.

### 4. Start

```bash
docker compose -f docker-compose.community.yml -f docker-compose.production.yml up --build -d
```

Check the API: `curl https://api.example.com/health/ready` answers when it can reach the database.

### 5. Create the admin at once

Open the site and finish the setup screen right after the first start. **Until the first staff account exists, whoever registers first becomes the admin.** If you cannot do it immediately, keep the site closed to other addresses until you can.

Then [configure email, storage and branding](/self-hosting/post-deploy-configuration/) and set up [backups](/self-hosting/backups/).

## What is in the compose file

`docker/docker-compose.community.yml` defines three services and two volumes:

| Service | Image or build | Port | Notes |
|---------|----------------|------|-------|
| `postgres` | `postgres:16-alpine` | internal | User, password and database are all `cosmiclms` by default |
| `api` | Built from `docker/Dockerfile.community` (target `api`) | `5001` | Waits for a healthy database. Health check polls `GET /health` |
| `web` | Built from the same Dockerfile (target `web`) | `3000` | Next.js standalone server |

| Volume | Contents |
|--------|----------|
| `cosmic_pgdata` | The database |
| `cosmic_secrets` | The generated `JWT_SECRET`, if you did not set your own |

On every start the `api` container:

1. Uses `JWT_SECRET` from the environment. If there is none, it generates one and keeps it in the `cosmic_secrets` volume.
2. Runs `prisma db push` to create or update tables. If a change would lose data, it stops and prints the reason.
3. Starts the API.

All variables are listed in [environment variables](/self-hosting/environment-variables/).

## Change the ports

Edit `ports:` in the compose file, for example `"8080:3000"`. If you use the site without a reverse proxy, change `NEXT_PUBLIC_API_URL`, `ALLOWED_ORIGINS` and `APP_URL` to match and rebuild with `--build`.
