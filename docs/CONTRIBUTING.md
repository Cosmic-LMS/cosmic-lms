# Contributing to Cosmic LMS

Thanks for your interest in contributing! This guide will help you get started.

## Development Setup

### Prerequisites

- [Bun](https://bun.sh/) 1.3+
- [PostgreSQL](https://www.postgresql.org/) 16+

### Getting Started

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms
./scripts/setup-community.sh   # stubs for the private modules
bun install
```

Clone without `--recurse-submodules`: the submodules are private and are not needed.

Create environment files:

```bash
cp apps/api/.env.example apps/api/.env
# Edit apps/api/.env — set DATABASE_URL and JWT_SECRET
```

```bash
cp apps/web/.env.example apps/web/.env.local
```

Initialize the database and start:

```bash
cd apps/api
bun run db:generate
bunx prisma db push
cd ../..
bun run dev
```

Frontend: http://localhost:3000 | Backend: http://localhost:5001

## Code Style

- **Formatter**: Prettier — run `bun run format` before committing
- **Linter**: ESLint — run `bun run lint` to check
- **Type check**: `bun run check-types`

No strict commit message convention is enforced, but please use clear, descriptive messages. Examples:

```
feat: add quiz block type to editor
fix: prevent double-fetch on dashboard mount
docs: update deployment guide with SMTP section
```

## Pull Request Process

1. Fork the repo and create a feature branch from `main`
2. Make your changes
3. Run checks:
   ```bash
   bun run lint
   bun run check-types
   bun run test:unit
   ```
4. Open a PR against `main` with a description of your changes

CI will automatically:
- Verify no cloud-edition code is included
- Run linter and type checks
- Build Docker images (API + Web)
- Run unit tests against PostgreSQL

## License of Your Contribution

The Community Edition is licensed under the [GNU AGPL v3.0](../LICENSE), and Cosmic Cloud
combines it with private modules. So that both can keep using your code, by opening a pull
request you confirm that:

- you wrote the contribution, or have the right to submit it;
- it is licensed to everyone under the AGPL v3.0, like the rest of this repository;
- you also grant Nikita Kulachenkov, the copyright holder of Cosmic LMS, a perpetual,
  worldwide, non-exclusive, royalty-free right to use, modify and distribute it under
  other license terms, including in Cosmic Cloud.

You keep the copyright to your work.

## Translations (i18n)

Translations use [next-intl](https://next-intl.dev/) with JSON files in `apps/web/messages/`.

### Structure

```
apps/web/messages/
├── en/
│   ├── common.json
│   ├── dashboard.json
│   ├── editor.json
│   └── ...
└── ru/
    ├── common.json
    ├── dashboard.json
    ├── editor.json
    └── ...
```

### Adding a translation

1. Add the key to both `en/` and `ru/` files in the relevant namespace
2. Use in components:
   ```tsx
   import { useTranslations } from 'next-intl'

   function MyComponent() {
     const t = useTranslations('namespace')
     return <p>{t('myNewKey')}</p>
   }
   ```

Keys are nested objects — e.g., `common.json` → `{ "errors": { "notFound": "..." } }` → `t('errors.notFound')`.

## Adding Content Block Types

Content blocks are the building blocks of lessons in the editor. To add a new type:

### 1. Schema

Add the type to the `ContentBlockType` enum in `apps/api/prisma/schema.prisma`:

```prisma
enum ContentBlockType {
  text
  image
  // ...
  my_new_type  // add here
}
```

Run `bun run db:generate` in `apps/api/` to regenerate the Prisma client.

### 2. Editor Component

Create `apps/web/app/(authenticated)/editor/lesson/[id]/components/editors/MyNewTypeBlockEditor.tsx`.

Look at existing editors (e.g., `TextBlockEditor.tsx`) for the pattern — each editor receives block data and an `onUpdate` callback.

### 3. Constants

Update `apps/web/app/(authenticated)/editor/lesson/[id]/components/editors/constants.ts`:

- Add an icon to `blockTypeIcons`
- Add a label to `getBlockTypeLabel()`

### 4. Translations

Add editor labels in `apps/web/messages/{en,ru}/editor.json`:

```json
{
  "myNewTypeBlock": "My New Type"
}
```

### 5. Student View

Add rendering for the new block type in the lesson viewer so students can see it.

## Project Structure

| Directory | Description |
|-----------|-------------|
| `apps/api/` | Hono backend (Bun runtime) |
| `apps/web/` | Next.js frontend |
| `packages/ui/` | Shared design system |
| `packages/shared/` | Shared types and utilities |
| `packages/eslint-config/`, `packages/typescript-config/` | Shared ESLint/TS configs |
| `docker/` | Docker and compose files |
| `docs/` | Project documentation |

## Useful Commands

| Command | Description |
|---------|-------------|
| `bun run dev` | Start all apps in dev mode |
| `bun run build` | Build all apps |
| `bun run lint` | Run ESLint |
| `bun run format` | Format with Prettier |
| `bun run check-types` | TypeScript type check |
| `bun run test` | Run all tests |
| `bun run test:unit` | Unit tests only |
| `bun run test:e2e` | E2E tests (Playwright) |

## Questions?

- Open a [GitHub Issue](https://github.com/Cosmic-LMS/cosmic-lms/issues) for bugs or feature ideas
- Email: [contact@cosmiclms.app](mailto:contact@cosmiclms.app)
