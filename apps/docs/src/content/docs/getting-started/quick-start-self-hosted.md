---
title: "Quick start, self-hosted"
description: "Try the Community Edition on your own computer with Docker Compose."
sidebar:
  order: 4
---

You need **Docker 20+** with Docker Compose.

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms/docker
docker compose -f docker-compose.community.yml up --build
```

This builds and starts three services: PostgreSQL 16, the API (port `5001`) and the web app (port `3000`). The first build downloads and compiles everything, so it takes a while. The database schema is created automatically.

When the log shows that both `api` and `web` are running, open <http://localhost:3000>. The setup wizard guides you through:

1. Preparing the database (if the tables are missing)
2. Initialising the school: **school name** and an optional **tagline**
3. Registering the first staff account. This user automatically becomes the **admin**

Then build your first course: from [step 2 of the Cloud guide](/getting-started/quick-start-cloud/#2-open-the-course-editor) on, everything works the same way.

Email (SMTP), file storage (S3-compatible) and branding are configured in **School Settings**. The first two need an encryption key, which the default compose file does not set, so read [Docker deployment](/self-hosting/docker/#prepare-for-production) first. See also [configuration after deploy](/self-hosting/post-deploy-configuration/).

:::caution
The default compose file is meant for trying things out on your own computer: it uses a well-known database password and plain HTTP. Until the first staff account exists, whoever opens the site first becomes its admin. Before exposing it to the internet, follow [Docker deployment](/self-hosting/docker/) and [reverse proxy and TLS](/self-hosting/reverse-proxy-tls/).
:::

For a development setup from source (Bun, PostgreSQL, hot reload) see [Contributing](/developers/contributing/).
