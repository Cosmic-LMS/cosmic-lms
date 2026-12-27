---
title: "API keys"
description: "Create a school API key to automate enrollments from external systems."
sidebar:
  order: 15
---

A school can have one **API key**. External systems such as a payment site use it to enroll or unenroll students without a user session. It is meant for automation, not for building a second client.

## Properties

- Format: `sk_` followed by 32 characters.
- The full key is shown **once**, at creation. Only a hash is stored. Keep it safe.
- Generating a new key **replaces** the previous one at once.
- Only admins can create, view (prefix and date only) or delete the key.
- Regenerating and deleting the key are limited to 5 requests per hour per IP address.
- Send it as `Authorization: Bearer sk_...`.

## Managing the key

The key is managed through the API with an **admin** session token (there is no button for it in the school settings UI in the Community build):

```bash
# 1. sign in to get a token (see Authentication)
# 2. create or regenerate
curl -X POST https://api.example.com/settings/api-key/regenerate \
  -H "Authorization: Bearer <admin JWT>"
# { "message": "...", "key": "sk_...", "prefix": "sk_abcd...wxyz" }

# check whether a key exists
curl https://api.example.com/settings/api-key -H "Authorization: Bearer <admin JWT>"

# delete
curl -X DELETE https://api.example.com/settings/api-key -H "Authorization: Bearer <admin JWT>"
```

## What an API key can do

The key is accepted by the `/curriculum` routes, and the following operations work without a user:

| Operation | Request |
|-----------|---------|
| Enroll a student in courses | `POST /curriculum/enrollments` with `{ "studentId": "<uuid>", "courseIds": [1, 2] }` |
| Unenroll students | `POST /curriculum/students/batch/unenroll` with `{ "studentIds": ["<uuid>"], "courseIds": [1] }` |

Enrolling sends the student an email notification and re-activates canceled enrollments. Other `/curriculum` routes still expect a signed-in user.

See the [API overview](/developers/api-overview/) for the rest of the API.
