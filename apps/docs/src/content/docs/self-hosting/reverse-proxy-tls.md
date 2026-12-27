---
title: "Reverse proxy and TLS"
description: "Put HTTPS in front of the app with Caddy, and configure cookies and CORS."
sidebar:
  order: 4
---

For HTTPS put a reverse proxy in front of the two services. Example with **Caddy**, which obtains certificates automatically:

```text
learn.example.com {
    reverse_proxy localhost:3000
}

api.example.com {
    reverse_proxy localhost:5001
}
```

The matching settings (`APP_URL`, `NEXT_PUBLIC_API_URL`, `COOKIE_DOMAIN` and others) are in [Docker deployment](/self-hosting/docker/#prepare-for-production).

## Why two names

The browser loads pages from the site and requests data straight from the API. It has to send the sign-in cookie to both, so:

- The site and the API need names under one parent domain, such as `learn.example.com` and `api.example.com`.
- Set `COOKIE_DOMAIN` to that parent with a leading dot: `.example.com`. Without it people sign in, but pages cannot load their data.
- Set `COOKIE_SECURE=true` whenever you serve HTTPS.
- List the exact address of the site in `ALLOWED_ORIGINS`, with `https://` and without a slash at the end.

:::caution
Do not put the API under `/api` on the domain of the site. The web app has its own routes at `/api`, and the two would collide.
:::

## Forwarded headers

The API limits sign-in attempts by client address, which it takes from `X-Forwarded-For`. The default expects one proxy in front of the API. With a CDN in front of the proxy set `TRUSTED_PROXY_HOPS=2`, see [environment variables](/self-hosting/environment-variables/).

The API derives the public origin for Telegram webhooks from `X-Forwarded-Proto` and `X-Forwarded-Host` when it sits behind a proxy. Make sure your proxy sets them (Caddy does by default), or set `TELEGRAM_WEBHOOK_BASE_URL`.

## Uploads and timeouts

If you upload files through the API, make sure your proxy allows request bodies of the sizes you need (images up to the limits shown in the editor; support attachments up to 10 MB). Keep `SHUTDOWN_TIMEOUT_MS` below the container stop timeout when your orchestrator restarts containers.

## Other proxies

Nginx, Traefik and cloud load balancers work the same way: terminate TLS, forward `/` to port 3000 and the API host to port 5001, and pass the standard forwarded headers.
