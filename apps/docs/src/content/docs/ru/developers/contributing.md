---
title: "Участие в разработке"
description: "Настройте окружение разработки и отправьте pull request."
sidebar:
  order: 2
---

Спасибо за интерес! Основное руководство — [`docs/CONTRIBUTING.md`](https://github.com/Cosmic-LMS/cosmic-lms/blob/main/docs/CONTRIBUTING.md) (на английском). Здесь его краткое изложение.

## Настройка окружения

Нужны [Bun](https://bun.sh/) 1.3+ и PostgreSQL 16+.

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms
./scripts/setup-community.sh   # заглушки для модулей Cloud
bun install

cp apps/api/.env.example apps/api/.env      # задайте DATABASE_URL и JWT_SECRET
cp apps/web/.env.example apps/web/.env.local

cd apps/api
bun run db:generate
bunx prisma db push
cd ../..
bun run dev
```

Фронтенд: <http://localhost:3000>. Бэкенд: <http://localhost:5001>.

## Стиль кода и проверки

| Команда | Что делает |
|---------|------------|
| `bun run format` | Prettier |
| `bun run lint` | ESLint |
| `bun run check-types` | Проверка типов TypeScript |
| `bun run test:unit` | Модульные тесты |
| `bun run test:integration` | Интеграционные тесты API (нужна база данных) |
| `bun run test:e2e` | Сквозные тесты Playwright |
| `bun run test` | Все тесты. В корне репозитория используйте её, а не `bun test` |

Пишите понятные, содержательные сообщения коммитов. Жёсткого соглашения нет, например `feat: add quiz block type to editor`.

## Pull request

1. Сделайте форк и создайте ветку от `main`.
2. Внесите изменения и запустите `lint`, `check-types` и `test:unit`.
3. Откройте PR в `main` с описанием.

CI проверяет, что в сборку не попал код cloud-версии, запускает линтер и проверку типов, собирает Docker-образы и запускает модульные тесты на PostgreSQL.

## Переводы

Интерфейс использует [next-intl](https://next-intl.dev/) с JSON-файлами в `apps/web/messages/en` и `apps/web/messages/ru`. Добавляйте каждый ключ в **оба** языка, а в компоненте используйте `useTranslations('namespace')`.

## Добавление нового типа контент-блока

1. Добавьте значение в перечисление `ContentBlockType` в `apps/api/prisma/schema.prisma` и выполните `bun run db:generate` в `apps/api`.
2. Создайте компонент редактора в `apps/web/app/(authenticated)/editor/lesson/[id]/components/editors/`.
3. Добавьте иконку и подпись в `editors/constants.ts`.
4. Добавьте подписи в `messages/{en,ru}/editor.json`.
5. Реализуйте отображение блока для студентов в просмотрщике уроков.

## Работа над этой документацией

Документация находится в `apps/docs` (Astro Starlight). Английские страницы лежат в `src/content/docs/`, русские — в `src/content/docs/ru/` с теми же именами файлов.

```bash
cd apps/docs
bun run dev      # http://localhost:4321
bun run build    # статический сайт в dist/
bun run lint     # проверка соответствия EN и RU, затем astro check
```

## Вопросы

Откройте [issue на GitHub](https://github.com/Cosmic-LMS/cosmic-lms/issues) или напишите на [contact@cosmiclms.app](mailto:contact@cosmiclms.app).
