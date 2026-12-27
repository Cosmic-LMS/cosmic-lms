---
title: "Upgrading"
description: "Update a Community installation safely."
sidebar:
  order: 5
---

```bash
cd cosmic-lms
git pull
cd docker
docker compose -f docker-compose.community.yml up --build
```

If you followed the [production steps](/self-hosting/docker/#prepare-for-production), add the second file and run it in the background:

```bash
docker compose -f docker-compose.community.yml -f docker-compose.production.yml up --build -d
```

On startup the API container runs `prisma db push`, which creates missing tables and columns without dropping existing data. Your data lives in the `cosmic_pgdata` Docker volume and survives rebuilds.

## Before you upgrade

1. **Back up the database**, see [backups](/self-hosting/backups/).
2. Read the commit log or release notes for the range you are pulling.
3. Keep your `JWT_SECRET` and `ENCRYPTION_KEY` unchanged.

## After you upgrade

- Check `GET /health` on the API. It returns the edition, version and `buildId`.
- Use `GET /health/ready` to confirm the database is reachable.
- Sign in and open a lesson as a smoke test.

:::note
`prisma db push` syncs the schema directly and does not run versioned migration files. Prisma refuses changes that would lose data. In that case the API container stops at startup and prints the reason in its logs, so restore your backup or adjust the schema before retrying.
:::

## Rolling back

Restore the previous git revision and rebuild, then restore the database backup if the schema changed.
