# Cosmic LMS

An open-source platform for running an online school: build courses from blocks, check
homework, follow student progress and issue certificates. Host it yourself for free, or use
the hosted version at [cosmiclms.app](https://cosmiclms.app).

**[Try the live demo](https://app.cosmiclms.app/demo)**: no account needed, the data is invented.

![A lesson with text and video, as a student sees it](docs/images/lesson.jpg)

![The lesson editor](docs/images/lesson-editor.jpg)

## What it does

- **Courses:** professions, courses, sections and lessons, with a block editor for text, images, video, code, quizzes, tasks, SQL exercises and custom HTML
- **Quizzes and homework:** four quiz types, projects with a grading rubric, review, rework and attempts
- **Students:** admin, teacher and student roles, enrollments, progress and school analytics
- **Motivation:** learning streaks, career path maps, a glossary with in-lesson hints, PDF certificates with public verification
- **Communication:** Telegram notifications, support chat, lesson and course feedback
- **Your brand:** school name, logo, light and dark themes, Google sign-in
- **Integration:** REST API with OpenAPI docs and API keys

The interface is available in English and Russian.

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

## Community Edition and Cosmic Cloud

| | Community Edition | Cosmic Cloud |
|---|---|---|
| Source | This repository, [AGPL-3.0](LICENSE) | Core plus private modules |
| Hosting | Your server | Hosted for you |
| Schools | One per installation | Many |
| AI tutor and homework pre-check, course sales, built-in video hosting | Not included | Private modules |

## Development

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
| `tools/mcp` | Read-only MCP server that lets AI assistants read your courses |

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
