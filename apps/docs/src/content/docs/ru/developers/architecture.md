---
title: "Архитектура"
description: "Структура монорепозитория, модель open-core, система плагинов."
sidebar:
  order: 1
---

## Монорепозиторий

Cosmic LMS — монорепозиторий на **Turborepo**, управляемый через **Bun** и написанный на **TypeScript**.

```text
cosmic-lms/
├─ apps/
│  ├─ web/               Фронтенд на Next.js (App Router, React 19, Tailwind, next-intl)
│  ├─ api/               Бэкенд на Hono под Bun, Prisma ORM, PostgreSQL
│  └─ docs/              Этот сайт документации (Astro Starlight)
├─ packages/
│  ├─ ui/                Дизайн-система и React-компоненты
│  ├─ shared/            Общие типы и утилиты
│  ├─ eslint-config/     Общая конфигурация ESLint
│  └─ typescript-config/ Базовые tsconfig
├─ docker/               Dockerfile, compose-файл и entrypoint Community-версии
└─ docs/                 Markdown-руководства (развёртывание, участие, безопасность)
```

| Слой | Технологии |
|------|------------|
| Фронтенд | Next.js (App Router), React 19, Tailwind. Браузер обращается к маршрутам `/api/*` веб-приложения, которые проксируют запросы в API |
| Бэкенд | REST API на Hono под Bun. Валидация через Zod, OpenAPI через `@hono/zod-openapi` |
| База данных | PostgreSQL через Prisma. Каждая сущность принадлежит **тенанту** (школе) |
| Инструменты | Turborepo, ESLint, Prettier, Bun test, Playwright |

## Модель open-core

Публичный репозиторий — это **Community Edition**. Cloud построен поверх него и добавляет хостинг для многих школ, биллинг и функции ИИ.

- Облачные функции не должны влиять на путь выполнения community-кода. Контрибьюторы могут улучшать ядро без ограничений.
- Репозиторий самодостаточен: CI проверяет, что в community-сборку не попал код cloud-версии.

## Перед локальной сборкой

После обычного `git clone` выполните один раз:

```bash
./scripts/setup-community.sh
```

Скрипт создаёт пустые заглушки для необязательных модулей Cloud, чтобы код собирался без них. Их экраны в Community не отображаются. При сборке в Docker скрипт запускается сам.

## Система плагинов (API)

При запуске API:

1. **Сначала регистрирует облачные маршруты**, если `CLOUD_EDITION=true` и облачный модуль присутствует. Поскольку маршрутизация работает по первому совпадению, облачные обработчики могут переопределять основные (например, аутентификацию).
2. Регистрирует **основные маршруты** (`/auth`, `/curriculum`, `/editor`, `/settings`, `/certificates` и др.).
3. Загружает **плагины** из `packages/*/src/manifest.ts` через `plugin-loader.ts`.
4. Подключает документ OpenAPI и Swagger UI.

Плагин экспортирует манифест:

```ts
interface PluginManifest {
  id: string
  name: string
  version: string
  registerRoutes: (ctx: PluginContext) => void
  i18nNamespaces?: string[]
  migrations?: string[]   // SQL-файлы относительно корня плагина
}
```

`PluginContext` содержит Hono-приложение `app`, `authMiddleware` и **сервисы платформы**: курсы, уроки, студенты, прогресс, проекты, контент-блоки, записи на курсы, шифрование, почта, прямой доступ к базе данных и скачивание видео. Отсутствующий или некорректный плагин пропускается с предупреждением, поэтому платформа продолжает работать.

`GET /edition` сообщает, какая редакция запущена: `community` или `cloud`.

## Путь запроса

```text
Браузер → Next.js (прокси /api/*, cookie авторизации) → Hono API → Prisma → PostgreSQL
```

API берёт JWT из заголовка `Authorization: Bearer` или из cookie `auth_token`. См. [аутентификацию](/ru/developers/authentication/).

## Модель данных

`Profession → Course → Section → Lesson → ContentBlock`, а также `Student`, `Staff`, `Enrollment`, `UserProgress`, `Project`, `Assignment`, `Attempt`, `Certificate`, `Feedback`, `GlossaryTerm`, `CareerPathNode` и таблицы чата поддержки. Перечисление `ContentBlockType` содержит `text`, `image`, `video`, `code`, `test`, `task`, `button`, `modal`, `html`. Полное описание находится в `apps/api/prisma/schema.prisma`.
