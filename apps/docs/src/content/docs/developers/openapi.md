---
title: "OpenAPI specification"
description: "Download the OpenAPI document or browse it in Swagger UI."
sidebar:
  order: 5
---

The API describes itself with **OpenAPI 3.1**. The specification is generated from Zod schemas in `apps/api/src/lib/openapi.ts` with `@hono/zod-openapi`.

| Where | Link |
|-------|------|
| Static copy for this site | [`/openapi.json`](/openapi.json) |
| Browsable reference | [API reference (Swagger UI)](/api-reference/) |
| Your own API server | `GET /doc` returns the JSON, and `GET /docs` serves Swagger UI, for example `http://localhost:5001/docs` |

The copy on this site is generated at documentation release time. To get the exact spec of the version you run, use `/doc` on your own server.

## What is covered

Authentication, health and branding, the course catalogue and lessons, editor CRUD for courses, sections, lessons and content blocks, enrollments, students, lesson progress, assignments and profile and branding settings: 37 paths in total. Other route groups are listed in the [API overview](/developers/api-overview/).

The security scheme is `Bearer` (a JWT from `/auth/login`). A school API key is also sent as a bearer token.

## Regenerating the static copy

If you change the API routes, regenerate the file in this repository:

```bash
cd apps/docs
bun run openapi:export
```

The script imports `createOpenAPIDoc()` from the API workspace and writes `public/openapi.json`. It needs no database or environment variables.
