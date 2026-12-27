---
title: "REST API overview"
description: "Conventions and the main resource groups of the Cosmic LMS REST API."
sidebar:
  order: 3
---

The API is a JSON REST API built with Hono. The base URL is your API host, for example `http://localhost:5001` locally or `https://api.example.com`. In Docker the web app proxies calls, but you can call the API directly.

:::tip
The machine-readable description is in the [OpenAPI specification](/developers/openapi/). It currently documents the most-used routes (37 paths). The route groups below are broader.
:::

## Conventions

- Request and response bodies are JSON. Errors look like `{ "error": "message" }`, sometimes with a `code` such as `ACCOUNT_DEACTIVATED` or `INVALID_API_KEY`.
- Authenticated responses are sent with `Cache-Control: private, no-store`.
- Rate limits apply: authentication endpoints 5 per minute, password reset requests 5 per 15 minutes, password reset confirmation 50 per 15 minutes, uploads 10 per minute, assignment submissions 10 per minute. A `429` response means you hit a limit.
- CORS is limited to the origins in `ALLOWED_ORIGINS`.
- Identifiers: students, staff, assignments, certificates and tenants use UUIDs. Courses, sections, lessons, professions and projects use integers.
- The API is multi-tenant by design. Community has one tenant, and all queries are scoped to the caller's tenant.

## Health and meta

| Route | Description |
|-------|-------------|
| `GET /` | Basic "API is running" message |
| `GET /health` | Liveness: `status`, `edition`, `version`, `buildId` |
| `GET /health/ready` | Readiness, checks the database. Returns `503` when it is down |
| `GET /edition` | Edition information |
| `GET /public/branding` | Public school branding, analytics IDs, chat widget code and support links |
| `GET /setup/status` | Setup state of a fresh installation |

## Resource groups

| Prefix | Purpose |
|--------|---------|
| `/auth` | Registration (staff, student), login, `/me`, token refresh, Google sign-in, password forgot, reset and change, email verification, staff roles |
| `/curriculum/courses`, `/sections`, `/lessons` | Read the curriculum, lesson content, resolve a lesson by course slug and lesson slug, progress |
| `/curriculum/professions`, `/career-graph`, `/glossary` | Professions, career path graph, glossary |
| `/curriculum/enrollments`, `/students` | Enrollments, student list and profiles, batch enroll and unenroll |
| `/curriculum/projects`, `/assignments` | Homework projects and assignments, review |
| `/curriculum/analytics`, `/activity`, `/momentum`, `/search` | Analytics, activity, Drive, search |
| `/curriculum/notifications`, `/feedback` | Notifications and feedback |
| `/editor` | CRUD for courses, sections, lessons and content blocks (staff). `/editor/shared-blocks` for shared blocks |
| `/databases` | External SQL databases and the SQL task query endpoint |
| `/settings` | Branding, profile, team, SMTP, storage, video hosting, feature flags, OAuth, Telegram, VK, analytics, chat widget, onboarding, API key |
| `/certificates` | Student certificates, admin issue and delete, public `GET /certificates/verify/:code` |
| `/upload`, `/video` | File uploads (S3) and video hosting |
| `/support` | Support chat messages and configuration |
| `/webhook` | Telegram, support bot and VK webhooks |
| `/docs`, `/doc` | Swagger UI and the OpenAPI JSON served by the API itself |

Routes are protected by role: for example `/editor` needs staff access and many `/settings` routes need an admin.

## Typical flows

**Read a course as a student**

1. `POST /auth/login` to get a token.
2. `GET /curriculum/courses` to list courses and `GET /curriculum/courses/{courseId}` for sections and lessons.
3. `GET /curriculum/lessons/{lessonId}` for content blocks and `POST /curriculum/lessons/{lessonId}/progress` to save progress.

**Build a course as staff**

1. `POST /editor/courses`, then `POST /editor/sections` and `POST /editor/lessons`.
2. `PUT /editor/lessons/{lessonId}/content-blocks` to replace all blocks of a lesson in bulk.

**Automate enrollments with an API key**: see [authentication](/developers/authentication/).
