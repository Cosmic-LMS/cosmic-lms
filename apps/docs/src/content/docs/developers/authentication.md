---
title: "Authentication"
description: "Sign in with email and password, use JWT tokens and school API keys."
sidebar:
  order: 4
---

The API supports two ways to authenticate.

## 1. User token (JWT)

Sign in to receive a token that is valid for **7 days**:

```bash
curl -X POST http://localhost:5001/auth/login \
  -H "Content-Type: application/json" \
  -d '{ "email": "teacher@example.com", "password": "...", "type": "staff" }'
```

| Field | Notes |
|-------|-------|
| `email`, `password` | Credentials |
| `type` | `staff` or `student` (default `student`) |
| `locale` | Optional, `en` or `ru` |

The response contains the user and a `token`. Send it on every request:

```http
Authorization: Bearer <token>
```

The browser app stores the token in an `auth_token` cookie, and the API accepts the cookie too. `POST /auth/refresh` returns a fresh token for a valid one (sliding session). `GET /auth/me` returns the current user with roles. Deactivated accounts get `401` with code `ACCOUNT_DEACTIVATED`.

Passwords must have at least 10 characters with upper and lower case letters, a digit and a special character.

## 2. School API key

For server-to-server automation. A key looks like `sk_` plus 32 characters, belongs to one school and is passed the same way:

```http
Authorization: Bearer sk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

- Keys are created, replaced and deleted by an **admin** through `POST /settings/api-key/regenerate`, `GET /settings/api-key` and `DELETE /settings/api-key`. The full key is returned **once**.
- A malformed key gets `401` with code `INVALID_API_KEY_FORMAT`, an unknown key gets `INVALID_API_KEY`.
- The key currently unlocks enrollment automation: `POST /curriculum/enrollments` and `POST /curriculum/students/batch/unenroll`. See the [user guide](/guide/api-keys/) for payloads and limits.
- Requests with an API key carry no user, so routes that need a user identity still return `401`.

Treat API keys like passwords: keep them on the server, never in browser code, and rotate them if they leak.

## Roles

Tokens carry the roles `student`, `teacher` and `admin`. Admin and teacher are *staff*. Many endpoints check roles, for example `requireAdmin` for settings and `requireEditorAccess` for databases.
