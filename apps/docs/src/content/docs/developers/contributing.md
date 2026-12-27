---
title: "Contributing"
description: "Set up a development environment and send a pull request."
sidebar:
  order: 2
---

Thanks for your interest! The canonical guide is [`docs/CONTRIBUTING.md`](https://github.com/Cosmic-LMS/cosmic-lms/blob/main/docs/CONTRIBUTING.md). This page summarises it.

## Development setup

You need [Bun](https://bun.sh/) 1.3+ and PostgreSQL 16+.

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms
./scripts/setup-community.sh   # stand-ins for the Cloud modules
bun install

cp apps/api/.env.example apps/api/.env      # set DATABASE_URL and JWT_SECRET
cp apps/web/.env.example apps/web/.env.local

cd apps/api
bun run db:generate
bunx prisma db push
cd ../..
bun run dev
```

Frontend: <http://localhost:3000>. Backend: <http://localhost:5001>.

## Code style and checks

| Command | What it does |
|---------|--------------|
| `bun run format` | Prettier |
| `bun run lint` | ESLint |
| `bun run check-types` | TypeScript type check |
| `bun run test:unit` | Unit tests |
| `bun run test:integration` | API integration tests (needs a database) |
| `bun run test:e2e` | Playwright end-to-end tests |
| `bun run test` | All tests. Use this, not `bun test`, in the repository root |

Use clear, descriptive commit messages. No strict convention is enforced, for example `feat: add quiz block type to editor`.

## Pull requests

1. Fork the repository and branch from `main`.
2. Make your change and run `lint`, `check-types` and `test:unit`.
3. Open a PR against `main` with a description.

CI checks that no cloud-edition code is included, runs lint and type checks, builds the Docker images and runs unit tests against PostgreSQL.

## Translations

The UI uses [next-intl](https://next-intl.dev/) with JSON files in `apps/web/messages/en` and `apps/web/messages/ru`. Add every key to **both** languages, then use it with `useTranslations('namespace')`.

## Adding a content block type

1. Add the value to the `ContentBlockType` enum in `apps/api/prisma/schema.prisma` and run `bun run db:generate` in `apps/api`.
2. Create an editor component in `apps/web/app/(authenticated)/editor/lesson/[id]/components/editors/`.
3. Add an icon and a label in `editors/constants.ts`.
4. Add the labels to `messages/{en,ru}/editor.json`.
5. Render the block for students in the lesson viewer.

## Working on these docs

The documentation lives in `apps/docs` (Astro Starlight). English pages are in `src/content/docs/`, Russian pages in `src/content/docs/ru/` with the same file names.

```bash
cd apps/docs
bun run dev      # http://localhost:4321
bun run build    # static site in dist/
bun run lint     # checks EN/RU page parity, then astro check
```

## Questions

Open a [GitHub issue](https://github.com/Cosmic-LMS/cosmic-lms/issues) or write to [contact@cosmiclms.app](mailto:contact@cosmiclms.app).
