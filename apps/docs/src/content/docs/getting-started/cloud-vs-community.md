---
title: "Cloud vs Community"
description: "Compare the hosted Cosmic Cloud with the self-hosted Community Edition."
sidebar:
  order: 5
---

Both editions run the same core code. Cloud adds a set of hosted and commercial modules on top.

|  | **Cosmic Cloud** | **Community Edition** |
|--|------------------|------------------------|
| Hosting | Managed by Cosmic LMS at [app.cosmiclms.app](https://app.cosmiclms.app) | Your own server, via Docker or from source |
| Schools per installation | Many (multi-tenancy): anyone can create their own school | One school per installation |
| Courses, lessons, content blocks, tests | Yes | Yes |
| Homework projects and review | Yes | Yes |
| Students, enrollments, analytics | Yes | Yes |
| Certificates, career paths, glossary | Yes | Yes |
| Feedback, support chat, Telegram bots | Yes | Yes |
| Google sign-in, API key, branding | Yes | Yes |
| Email delivery | Managed for you | You configure your own SMTP server |
| File storage for images and files | Managed for you | You connect any S3-compatible storage |
| Video hosting | Built-in video hosting, set up with one click | Connect your own Bunny Stream library, or use YouTube, Vimeo or direct mp4 links |
| AI features (student tutor, assignment pre-check) | On request, write to [contact@cosmiclms.app](mailto:contact@cosmiclms.app) | Not included |
| Accepting payments for courses | Yes | Not included |
| Plans, billing and usage | Yes ([plans and billing](/guide/plans-and-billing/)) | Not applicable, you pay for your own infrastructure |
| White-label branding | Yes | Not included |
| Updates | Automatic | Manual, see [upgrading](/self-hosting/upgrading/) |
| Backups and uptime | Handled by the service | Your responsibility, see [backups](/self-hosting/backups/) |
| Source code | Private modules | Open-source core (AGPL v3.0), see [license](/legal/license/) |

:::note
Community does not include the AI and payment modules, so their screens simply do not appear. The core product is not limited artificially: everything in the Community column works without a licence key.
:::

## Which one should I choose?

- **Choose Cloud** if you want to start teaching today, do not want to maintain servers, or need built-in video hosting or payments.
- **Choose Community** if you need full control over data and infrastructure, have to host in a specific region or network, or want to modify the platform for internal use.

If you are unsure, write to [contact@cosmiclms.app](mailto:contact@cosmiclms.app).
