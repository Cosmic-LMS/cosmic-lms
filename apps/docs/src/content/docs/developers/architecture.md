---
title: "Architecture"
description: "Monorepo layout, the open-core model and the plugin system."
sidebar:
  order: 1
---

## Monorepo

Cosmic LMS is a **Turborepo** monorepo managed with **Bun** and written in **TypeScript**.

```text
cosmic-lms/
├─ apps/
│  ├─ web/               Next.js frontend (App Router, React 19, Tailwind, next-intl)
│  ├─ api/               Hono backend on Bun, Prisma ORM, PostgreSQL
│  └─ docs/              This documentation site (Astro Starlight)
├─ packages/
│  ├─ ui/                Design system and React components
│  ├─ shared/            Shared types and utilities
│  ├─ eslint-config/     Shared ESLint config
│  └─ typescript-config/ Shared tsconfig bases
├─ docker/               Community Dockerfile, compose file and entrypoint
└─ docs/                 Markdown guides (deployment, contributing, security)
```

| Layer | Technology |
|-------|------------|
| Frontend | Next.js (App Router), React 19, Tailwind. The browser calls the web app's `/api/*` routes, which proxy to the API |
| Backend | Hono REST API on Bun. Validation with Zod, OpenAPI via `@hono/zod-openapi` |
| Database | PostgreSQL through Prisma. Every entity belongs to a **tenant** (school) |
| Tooling | Turborepo, ESLint, Prettier, Bun test, Playwright |

## Open-core model

The public repository is the **Community Edition**. Cloud is built on top of it and adds hosting for many schools, billing and AI features.

- Cloud features must not affect the community code path. Contributors can improve the core without restrictions.
- The repository is complete on its own: CI verifies that the community build includes no cloud-edition code.

## Before a local build

After a plain `git clone`, run this once:

```bash
./scripts/setup-community.sh
```

It creates empty stand-ins for the optional Cloud modules, so that the code compiles without them. Their screens do not appear in Community. The Docker build runs the script for you.

## Plugin system (API)

On startup the API:

1. **Registers cloud routes first** when `CLOUD_EDITION=true` and the cloud module is present. Because routing is first-match, cloud handlers can override core ones (for example authentication).
2. Registers the **core routes** (`/auth`, `/curriculum`, `/editor`, `/settings`, `/certificates`, ...).
3. Loads **plugins** from `packages/*/src/manifest.ts` through `plugin-loader.ts`.
4. Mounts the OpenAPI document and Swagger UI.

A plugin exports a manifest:

```ts
interface PluginManifest {
  id: string
  name: string
  version: string
  registerRoutes: (ctx: PluginContext) => void
  i18nNamespaces?: string[]
  migrations?: string[]   // SQL files relative to the plugin root
}
```

`PluginContext` carries the Hono `app`, the `authMiddleware` and **platform services**: courses, lessons, students, progress, projects, content blocks, enrollments, crypto, email, raw database access and video download. A plugin that is missing or invalid is skipped with a warning, so the platform keeps running.

`GET /edition` reports whether the instance is `community` or `cloud`.

## Request flow

```text
Browser → Next.js (/api/* proxy, auth cookie) → Hono API → Prisma → PostgreSQL
```

The API reads the JWT from `Authorization: Bearer` or from the `auth_token` cookie. See [authentication](/developers/authentication/).

## Content model

`Profession → Course → Section → Lesson → ContentBlock`, plus `Student`, `Staff`, `Enrollment`, `UserProgress`, `Project`, `Assignment`, `Attempt`, `Certificate`, `Feedback`, `GlossaryTerm`, `CareerPathNode` and support chat tables. The `ContentBlockType` enum holds `text`, `image`, `video`, `code`, `test`, `task`, `button`, `modal`, `html`. The full definition is in `apps/api/prisma/schema.prisma`.
