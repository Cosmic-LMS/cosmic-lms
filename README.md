<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" alt="" width="88">
</picture>

# Cosmic LMS

**The open-source platform for running your own online school.**

Build courses from blocks, let students practise right inside the lesson,<br>
review homework against clear criteria and see who needs help.

**[Try the live demo](https://app.cosmiclms.app/demo)** ·
[Documentation](https://docs.cosmiclms.app) ·
[Quick start](#quick-start) ·
[Hosted version](https://cosmiclms.app)

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-6d4aff)](LICENSE)
![Interface: English and Russian](https://img.shields.io/badge/interface-English%20%7C%20Русский-6d4aff)
![Self-hosted with Docker](https://img.shields.io/badge/self--hosted-Docker-6d4aff)

</div>

![A lesson as a student sees it: a quiz with an explanation, a practice button, a homework task and the course outline](docs/images/lesson.jpg)

The demo needs no account. Enter as a student, a teacher or an admin and click anything: the data is
invented and nothing is saved.

## Why Cosmic LMS

- **Practice is part of the lesson.** Quizzes, SQL exercises and homework sit between the paragraphs, not in a separate section.
- **Everything a school needs is in one place.** Courses, students, reviews, certificates, support chat and analytics.
- **It is yours.** Run it on your own server, under your own name and logo, with your data in your own database.
- **No license keys.** Everything listed below works in the self-hosted edition.

## What is inside

### Lessons that make students do things

A lesson is a list of blocks: text, images, video, code, quizzes, homework, SQL exercises, custom
HTML, buttons that reveal the next step and pop-up windows with their own content.

- **Four quiz types:** multiple choice, ordering, matching and fill in the blanks, each with explanations
- **SQL exercises:** students write a query, run it against a real database that you connect, and get checked against the expected result
- **Video:** YouTube, Vimeo, direct links or your own Bunny Stream library, with subtitles and backup sources
- **Glossary:** mark a word in the text and students get a definition on hover, with a link to the full article

<p align="center">
  <img src="docs/images/sql-task.jpg" alt="An SQL exercise: the student's query, a success message and the returned rows" width="560">
</p>

### An editor made of blocks

Courses are organised as professions, courses, sections and lessons. Drag blocks to reorder them,
insert a new one anywhere, and turn a block into a shared one to reuse it across lessons. When you
edit the original, every linked copy changes too.

Admins choose which block and quiz types their teachers can use.

<p align="center">
  <img src="docs/images/lesson-editor.jpg" alt="The lesson editor with the menu for adding a new block" width="620">
</p>

### Homework with clear criteria

Each project has a rubric, a passing score and a number of attempts. A teacher takes a submission,
marks every criterion, leaves a comment and either passes the work or sends it back for rework.

- Unsent reviews are saved as drafts, and past attempts stay in the history
- Teachers can be limited to the courses they review
- Reviewers and students get notifications in the app and in Telegram

![Reviewing homework: the rubric on the left, the student's answer on the right](docs/images/homework-review.jpg)

### A map of the whole journey

Generate a career path from your courses, then arrange it by hand. Students see where they are,
what comes next and which lessons are a deep dive or a bonus.

An optional activity score with day streaks and a yearly heatmap keeps them coming back. At the end
they get a PDF certificate, and anyone can check that it is real by its code.

![A career path map with completed, current and upcoming lessons](docs/images/career-map.jpg)

### See who needs help

School analytics shows active students, enrollments and completion, and lists the students who
stopped partway through a course. Lesson reactions and section surveys show which lessons are boring,
too hard or broken.

![School analytics in the light theme](docs/images/analytics-light.jpg)

### And the rest

- **People:** admin, teacher and student roles, enrollment in bulk, student profiles with progress and homework
- **Support chat:** students write from the site, Telegram or VK, and you answer from Telegram
- **Your brand:** school name, logo and icon, light and dark themes, sign-in with Google
- **Integrations:** a REST API with OpenAPI docs, a key for enrolling students from other systems, Google Analytics and Yandex Metrika
- **AI assistants:** a read-only [MCP server](tools/mcp) that lets Claude and other assistants read your courses
- **Languages:** the interface is in English and Russian

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose 2.20 or newer.

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms
docker compose up --build
```

The first build takes a while. Then open http://localhost:3000 and follow the setup wizard.
The first account you register becomes the admin.

> [!WARNING]
> The default setup is for trying things out: it uses a well-known database password and
> plain HTTP. Read the [Deployment Guide](docs/DEPLOYMENT.md) before you expose it to the internet.

Next: [create a school and publish the first lesson](https://docs.cosmiclms.app/guide/creating-a-school/),
connect [file storage, email and video](https://docs.cosmiclms.app/self-hosting/post-deploy-configuration/),
set up [backups](https://docs.cosmiclms.app/self-hosting/backups/).

## Self-hosted or hosted

Don't want to run a server? [Cosmic Cloud](https://cosmiclms.app) is the same platform, hosted for you.

| | Community Edition (this repository) | Cosmic Cloud |
|---|---|---|
| Courses, homework, analytics, certificates | Yes | Yes |
| Hosting, updates and backups | You | Done for you |
| Schools | One per installation | Many |
| File storage and email | Connect your own | Included |
| Video | YouTube, Vimeo, links or your Bunny Stream | Built-in hosting |
| Selling courses | Not included | Yes |
| AI tutor and homework pre-check | Not included | On request |
| Price | Free, [AGPL-3.0](LICENSE) | [Plans](https://cosmiclms.app) |

## Development

The web app is Next.js, the API is Hono on Bun with Prisma and PostgreSQL, and all of it is TypeScript.
You need [Bun](https://bun.sh/) 1.3+ and PostgreSQL 16+.

```bash
./scripts/setup-community.sh                  # run once after cloning
bun install

cp apps/api/.env.example apps/api/.env        # set DATABASE_URL and JWT_SECRET
cp apps/web/.env.example apps/web/.env.local

cd apps/api
bun run db:generate
bunx prisma db push
cd ../..

bun run dev
```

The web app runs on http://localhost:3000 and the API on http://localhost:5001.

| Directory | What is inside |
|---|---|
| `apps/web` | Next.js frontend |
| `apps/api` | Hono API on Bun, with Prisma and PostgreSQL |
| `apps/docs` | Documentation site (Astro Starlight) |
| `packages/` | Shared UI, types and configs |
| `tools/mcp` | Read-only MCP server for AI assistants |

Tests: `bun run test:unit`, `bun run test:integration` (needs a database) and `bun run test:e2e`.
In the repository root use `bun run test`, not `bun test`.

## Contributing

Bug reports, ideas and pull requests are welcome. Start with the
[Contributing Guide](docs/CONTRIBUTING.md).

Found a security problem? Please don't open an issue. Follow the
[Security Policy](docs/SECURITY.md).

## License

Copyright (C) 2025-2026 Nikita Kulachenkov.

The code in this repository is licensed under the [GNU Affero General Public License v3.0](LICENSE)
(`AGPL-3.0-only`). You can use it commercially. If you run a modified version as a network
service, you must offer its source code to its users.

The name "Cosmic LMS" and the logo are trademarks and are not covered by that license. See
[TRADEMARKS.md](TRADEMARKS.md).
