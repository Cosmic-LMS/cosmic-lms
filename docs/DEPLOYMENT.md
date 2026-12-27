# Self-Hosted Deployment Guide

This guide covers deploying Cosmic LMS Community Edition on your own server.

## Requirements

- **Docker** 20+ with Docker Compose (recommended)
- Or: **Bun** 1.3+, **PostgreSQL** 16+
- S3-compatible storage for file uploads (optional, configured in admin panel)
- SMTP server for email verification (optional, configured in admin panel)

## Quick Start with Docker

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms/docker
docker compose -f docker-compose.community.yml up --build
```

Open http://localhost:3000 in a couple of minutes. The first run will automatically:
1. Start PostgreSQL
2. Run database migrations
3. Start the API and Web servers

### First-Time Setup

After the app is running:

1. Open http://localhost:3000 — you'll be guided through initial setup
2. Create a tenant (your school name)
3. Register the first staff account — this user automatically becomes **admin**

> **Security: finish setup before exposing the instance.** Until the first staff
> account exists, *whoever registers first becomes admin*. Do the setup while the
> instance is reachable only by you (localhost, VPN, firewall/IP allow-list on the
> reverse proxy), or complete it right after the first start. Later staff
> registrations get the `student` role and must be promoted by an admin; roles in
> the registration request are ignored.

### Production Configuration

For production, create a `.env` file or set environment variables in `docker-compose.community.yml`:

```yaml
api:
  environment:
    JWT_SECRET: <generate with: openssl rand -base64 32>
    ENCRYPTION_KEY: <generate with: openssl rand -hex 32>
```

If `JWT_SECRET` is not set, the API generates a random 44-character secret on first start and stores it in `/app/secrets/jwt_secret`, which `docker-compose.community.yml` mounts as the named volume `cosmic_secrets`. Sessions therefore survive restarts and `docker compose up --force-recreate`, but are lost if you delete the volume (`docker compose down -v`). For production, set `JWT_SECRET` explicitly (at least 32 characters, not the `.env.example` placeholder): it also lets you rotate or share the secret between replicas.

---

## Environment Variables

### API (`apps/api`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `JWT_SECRET` | Yes | auto-generated | Secret for signing JWT tokens (min 32 chars) |
| `ENCRYPTION_KEY` | No | — | Hex string (64 chars) for encrypting SMTP/S3 credentials. Required if you configure email or storage |
| `PORT` | Yes | — | API server port (e.g. `5001`) |
| `ALLOWED_ORIGINS` | Yes | — | Comma-separated CORS origins (e.g. `http://localhost:3000`) |
| `APP_URL` | No | `http://localhost:3000` | Public app URL, used in email links |
| `NODE_ENV` | No | `development` | Set to `production` for deployments |
| `TRUSTED_PROXY_HOPS` | No | `1` | Number of trusted reverse proxies that append to `X-Forwarded-For` in front of the API. The client IP used for rate limiting is the entry this many positions from the right. `1` = one proxy (Traefik/nginx/Railway) or calls from the web app over the internal network; `2` = CDN + proxy, or the web app calling the API through its public URL; `0` = API exposed directly (socket IP is used). Never trust the left-most entry: clients can set it |
| `TRUSTED_CLIENT_IP_HEADER` | No | — | Header your edge always overwrites with the client IP (e.g. `cf-connecting-ip`). Takes precedence over `X-Forwarded-For`. Only set it if clients cannot reach the API bypassing that edge |
| `SMTP_TLS_REJECT_UNAUTHORIZED` | No | `true` | The SMTP server's TLS certificate is verified. Set to `false` only on a self-hosted install whose mail server uses a self-signed certificate |

### Web (`apps/web`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | Yes | — (`http://localhost:5001` in Docker) | Public API URL (accessible from browser). Inlined into the browser bundle **at build time** — see below |
| `API_URL_INTERNAL` | No | same as above | Internal API URL for server-side requests (e.g. `http://api:5001` in Docker) |
| `NEXT_PUBLIC_CLOUD_EDITION` | No | `false` | Must be `false` for community edition |
| `COOKIE_DOMAIN` | No | — | Set for cross-subdomain cookie sharing (e.g. `.example.com`) |
| `COOKIE_SECURE` | No | follows `NODE_ENV` | Set to `true` if behind HTTPS |
| `TRUSTED_PROXY_HOPS` / `TRUSTED_CLIENT_IP_HEADER` | No | `1` / — | Same meaning as for the API, applied to requests reaching the web server. The web server forwards the resolved client IP to the API as a single-entry `X-Forwarded-For` |
| `CSRF_TRUSTED_ORIGINS` | No | — | Extra origins (comma-separated) allowed to send state-changing requests to the web app's `/api/*` routes. By default only the app's own origin is accepted (`Sec-Fetch-Site` / `Origin` check). Your reverse proxy must pass the public host as `Host` or `X-Forwarded-Host` |
| `CSP_FRAME_ANCESTORS` | No | `'self'` + Yandex Metrika/Webvisor | Space-separated `frame-ancestors` list for the enforced CSP (clickjacking protection), e.g. `'self'` or `'none'`. Read at **build** time. A full CSP is also sent as `Content-Security-Policy-Report-Only` (see `apps/web/security-headers.js`); check the browser console for violations before enforcing it |

---

## Database Setup

### Docker (automatic)

The Docker entrypoint runs `prisma db push` automatically on every start. This is non-destructive — it creates missing tables without dropping existing data.

### Manual

```bash
cd apps/api
cp .env.example .env
# Edit .env — set DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY

bun run db:generate   # Generate Prisma Client
bunx prisma db push   # Create/update tables
```

---

## Post-Deploy Configuration

All of the following are configured through the admin panel (Settings page) after your first admin account is created.

### SMTP (Email)

Required for: email verification, password reset emails.

Go to **Settings > Email** and enter your SMTP credentials:
- Host, port, secure flag
- Username and password
- "From" email address

The system will test the connection before saving. SMTP passwords are encrypted with your `ENCRYPTION_KEY`.

The mail server's TLS certificate is verified. If your own mail server uses a self-signed certificate, set `SMTP_TLS_REJECT_UNAUTHORIZED=false` on the API.

If SMTP is not configured, email verification is skipped for new registrations.

### File Storage (S3-Compatible)

Required for: image and file uploads in courses.

Go to **Settings > Storage** and enter your S3 credentials:
- Endpoint, region, bucket
- Access key and secret key
- Public URL (for serving files)

Works with AWS S3, MinIO, Cloudflare R2, or any S3-compatible provider. Credentials are encrypted with your `ENCRYPTION_KEY`.

### Branding

Go to **Settings > Branding** to customize:
- School name and tagline
- Logo and icon
- Public registration toggle

---

## Reverse Proxy (Production)

For HTTPS, put a reverse proxy in front of the app. Example with **Caddy**:

```
example.com {
    reverse_proxy localhost:3000
}

api.example.com {
    reverse_proxy localhost:5001
}
```

Then update your environment:

```yaml
api:
  environment:
    ALLOWED_ORIGINS: https://example.com
    APP_URL: https://example.com

web:
  environment:
    COOKIE_SECURE: "true"
```

`NEXT_PUBLIC_API_URL` is baked into the web bundle when the image is built, so with Docker it is a build argument, not just a runtime variable. `docker-compose.community.yml` reads it from the environment (default `http://localhost:5001`):

```bash
NEXT_PUBLIC_API_URL=https://api.example.com docker compose -f docker/docker-compose.community.yml up --build
```

Changing it later requires rebuilding the web image (`--build`). When building the image directly use `docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com --target web -f docker/Dockerfile.community .`.

If API and Web share the same domain (API proxied at `/api`), you don't need `COOKIE_DOMAIN`. If they're on different subdomains, set `COOKIE_DOMAIN=.example.com`.

With `COOKIE_DOMAIN` the session cookie is sent on cross-site requests (`SameSite=None`), so both the API and the web app refuse state-changing, cookie-authenticated requests unless they come from an allowed origin (`ALLOWED_ORIGINS` on the API, the app's own origin on the web) and carry `application/json` or multipart bodies. Every origin that serves the web app must therefore be listed in `ALLOWED_ORIGINS`.

---

## Updating

```bash
cd cosmic-lms
git pull
cd docker
docker compose -f docker-compose.community.yml up --build
```

Database migrations run automatically on startup. Your data is preserved in the `cosmic_pgdata` Docker volume.

### Backup Before Updating

```bash
docker compose -f docker-compose.community.yml exec postgres \
  pg_dump -U cosmiclms cosmiclms > backup_$(date +%Y%m%d).sql
```

---

## Troubleshooting

### App won't start — "Missing required environment variable"

All required variables must be set. Check the tables above and ensure `DATABASE_URL`, `JWT_SECRET`, and `ENCRYPTION_KEY` are configured.

### "JWT_SECRET must be changed from the example value" / "ENCRYPTION_KEY must be 32 bytes"

The API refuses to start with the `.env.example` secrets, placeholders, secrets
shorter than 32 characters, or a malformed `ENCRYPTION_KEY` (must be 64 hex
chars or base64 of 32 bytes). Without `ENCRYPTION_KEY`, saving provider
credentials (payments, Telegram, storage) fails instead of storing them in
plaintext.


Generate a proper secret:
```bash
openssl rand -base64 32
```

### Database connection refused

- Verify PostgreSQL is running and accepting connections
- Check `DATABASE_URL` format: `postgresql://user:password@host:5432/dbname`
- In Docker: the `api` service waits for `postgres` to be healthy, but a slow startup may cause initial failures — it will retry automatically

### Uploads fail with "Storage not configured"

Configure S3-compatible storage in **Settings > Storage**. Community edition does not support local filesystem storage.

### Emails not sending

- Configure SMTP in **Settings > Email**
- Verify `ENCRYPTION_KEY` is set (required for storing SMTP credentials)
- Use the "Send test email" button to verify your configuration
- If SMTP is not needed, email verification is automatically skipped

### Port conflicts

Change the exposed ports in `docker-compose.community.yml`:
```yaml
ports:
  - "8080:3000"   # Web on port 8080
  - "8081:5001"   # API on port 8081
```

Update `NEXT_PUBLIC_API_URL` and `ALLOWED_ORIGINS` accordingly.

---

## Support

- GitHub Issues: for bug reports and feature requests
- Email: [contact@cosmiclms.app](mailto:contact@cosmiclms.app)
- Security: see [SECURITY.md](SECURITY.md)
