---
title: "Security policy"
description: "How to report a vulnerability and what to expect."
sidebar:
  order: 2
---

If you find a security vulnerability in Cosmic LMS, please report it responsibly.

**Email:** [contact@cosmiclms.app](mailto:contact@cosmiclms.app)

:::caution
Do **not** open a public GitHub issue for security problems.
:::

## What to include

- A description of the vulnerability
- Steps to reproduce
- The potential impact
- A suggested fix, if you have one

## What to expect

| Step | Target |
|------|--------|
| Acknowledgment | within **48 hours** |
| Status update | within **7 days** |
| Fix for confirmed vulnerabilities | within **30 days** (aim) |

## In scope

- Authentication and authorization bypasses
- SQL injection, XSS, CSRF
- Remote code execution
- Data exposure or leakage
- Privilege escalation

## Out of scope

- Denial of service (DoS and DDoS)
- Social engineering
- Issues in third-party dependencies (report them upstream)
- Issues that require physical access

## Hall of fame

We thank the researchers who help keep Cosmic LMS safe. Contributors are listed with their permission.

## Hardening your self-hosted install

- Set strong, unique `JWT_SECRET` and `ENCRYPTION_KEY` values and keep them out of version control.
- Serve over HTTPS and set `COOKIE_SECURE=true`.
- Change the default PostgreSQL password and do not expose port 5432.
- Keep the application [up to date](/self-hosting/upgrading/) and [back it up](/self-hosting/backups/).
