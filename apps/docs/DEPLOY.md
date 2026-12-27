# Hosting the docs

`apps/docs` is a static [Astro Starlight](https://starlight.astro.build) site: English at `/`, Russian at `/ru/`, search by Pagefind. It builds from the Markdown files in `src/content/docs/`. A new page appears in the menu by itself.

Address: **https://docs.cosmiclms.app**

## How it is published

The site is a separate Railway service that watches the `main` branch. A push that changes `apps/docs/` rebuilds it, and nothing else restarts.

`Dockerfile` builds the site with Node and serves the files with Caddy (`Caddyfile`). It needs no environment variables and nothing outside this folder. If the build finds a broken internal link, it fails and the previous version stays online.

## Set up the Railway service

Create a service from the GitHub repository and set:

| Setting | Value |
|---------|-------|
| Branch | `main` |
| Root Directory | `/apps/docs` |
| Builder | Dockerfile, path `/apps/docs/Dockerfile` |
| Watch Paths | `/apps/docs/**` |
| Healthcheck Path | `/healthz` |

## Connect the domain

1. In the service open *Settings*, *Networking*, *Custom Domain* and enter `docs.cosmiclms.app`.
2. Railway shows two records. Add both to the `cosmiclms.app` zone in Cloudflare: a `CNAME` for `docs` and a `TXT` for verification. Set the `CNAME` to *DNS only*, like the other records of the zone.
3. Wait until Railway shows the domain as verified. It issues the HTTPS certificate itself.

## Work on it locally

```bash
bun install            # from the repository root
cd apps/docs
bun run dev            # http://localhost:4321
bun run build          # writes dist/, checks internal links, builds the search index and llms.txt
bun run lint           # every English page has a Russian twin, types are valid
```

Node 22.12+ is required (Astro 6).

## Notes

- `scripts/generate-llms.mjs` runs after `astro build` and writes `llms.txt` and `llms-full.txt` for AI assistants. A new section folder must be added to its `SECTIONS` list.
- `public/openapi.json` and `public/api-reference/` (Swagger UI from cdnjs) are static files. Regenerate the spec with `bun run openapi:export` when the API routes change, then commit the result.
- `site` in `astro.config.mjs` is used for the sitemap and canonical links.
