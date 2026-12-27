---
title: "Backups"
description: "Back up and restore the PostgreSQL database and keep your secrets."
sidebar:
  order: 6
---

## What to back up

| What | Where it lives |
|------|----------------|
| Database (courses, users, progress, settings) | The `postgres` service, volume `cosmic_pgdata` |
| Uploaded images and files | Your S3-compatible bucket, back up with your provider's tools |
| Videos | Your video host (Bunny Stream) or the original files |
| `JWT_SECRET`, `ENCRYPTION_KEY` and your `.env` | Your secret store. Losing `ENCRYPTION_KEY` makes stored credentials unreadable |

## Dump the database

```bash
cd docker
docker compose -f docker-compose.community.yml exec postgres \
  pg_dump -U cosmiclms cosmiclms > backup_$(date +%Y%m%d).sql
```

Run it from a scheduler (cron) and copy the file off the server.

## Restore

```bash
docker compose -f docker-compose.community.yml exec -T postgres \
  psql -U cosmiclms cosmiclms < backup_20250101.sql
```

Restore into an empty database. Then start the API so `prisma db push` can bring the schema up to date.

## Test your backups

Periodically restore into a throw-away stack and sign in. A backup that has never been restored is only a hope.
