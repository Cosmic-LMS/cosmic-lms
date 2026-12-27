---
title: "Развёртывание в Docker"
description: "Установка Cosmic LMS Community Edition через Docker Compose: проба на своём компьютере, затем сервер с доменом и HTTPS."
sidebar:
  order: 1
---

## Требования

- **Docker** 20+ с Docker Compose и **git**
- Для продакшена: сервер, два DNS-имени, которые на него указывают (для сайта и для API), и reverse proxy, который получает HTTPS-сертификаты
- По желанию: S3-совместимое хранилище для загрузок и SMTP-сервер для почты. Оба настраиваются позже в панели администратора

Запуск из исходников на **Bun** 1.3+ и **PostgreSQL** 16+ описан в разделе [Участие в разработке](/ru/developers/contributing/).

## Попробуйте на своём компьютере

```bash
git clone https://github.com/Cosmic-LMS/cosmic-lms.git
cd cosmic-lms/docker
docker compose -f docker-compose.community.yml up --build
```

Откройте <http://localhost:3000> и пройдите экран настройки: название школы, затем первая учётная запись персонала. Она становится **админом**.

Этот вариант работает только в браузере на том же компьютере. Чтобы открывать сайт с других устройств, выполните шаги для продакшена ниже.

Чтобы остановить, нажмите `Ctrl+C`. Чтобы удалить вместе с данными, выполните `docker compose -f docker-compose.community.yml down -v`.

## Подготовка к продакшену

В примерах сайт работает на `learn.example.com`, а API на `api.example.com`. У обоих имён должен быть общий родительский домен (здесь `example.com`), потому что браузер отправляет cookie входа и туда, и туда.

Выполните эти шаги **до первого запуска**. Пароль базы данных задаётся только при её создании.

### 1. Создайте файл настроек

В папке `docker` создайте файл `.env`:

```bash
POSTGRES_PASSWORD=<openssl rand -hex 24>
JWT_SECRET=<openssl rand -base64 32>
ENCRYPTION_KEY=<openssl rand -hex 32>
APP_URL=https://learn.example.com
NEXT_PUBLIC_API_URL=https://api.example.com
COOKIE_DOMAIN=.example.com
```

Замените каждое `<...>` результатом этой команды. Храните копию файла в надёжном месте и никогда не добавляйте его в git.

| Переменная | Зачем нужна |
|------------|-------------|
| `POSTGRES_PASSWORD` | Заменяет общеизвестный пароль по умолчанию. Используйте только буквы и цифры, потому что значение попадает в строку подключения |
| `JWT_SECRET` | Подписывает сессии пользователей. Не короче 32 символов |
| `ENCRYPTION_KEY` | Шифрует учётные данные SMTP, хранилища и ботов, которые вы вводите в панели администратора. Без него их нельзя сохранить. Если ключ потерять или сменить, сохранённые данные нельзя будет прочитать |
| `APP_URL` | Адрес сайта. Используется в письмах и как разрешённый источник запросов к API |
| `NEXT_PUBLIC_API_URL` | Адрес API, каким его видит браузер. Встраивается в веб-образ, поэтому после изменения нужна пересборка |
| `COOKIE_DOMAIN` | Общий родительский домен с точкой в начале |

### 2. Добавьте настройки продакшена

В той же папке создайте `docker-compose.production.yml`:

```yaml
services:
  postgres:
    environment:
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set it in .env}
  api:
    environment:
      DATABASE_URL: postgresql://cosmiclms:${POSTGRES_PASSWORD}@postgres:5432/cosmiclms
      ENCRYPTION_KEY: ${ENCRYPTION_KEY:?set it in .env}
      ALLOWED_ORIGINS: ${APP_URL:?set it in .env}
      APP_URL: ${APP_URL}
  web:
    environment:
      COOKIE_SECURE: "true"
      COOKIE_DOMAIN: ${COOKIE_DOMAIN:?set it in .env}
```

`JWT_SECRET` и `NEXT_PUBLIC_API_URL` основной compose-файл уже берёт из `.env`.

### 3. Настройте reverse proxy

Направьте оба имени на сервер и передавайте `learn.example.com` на порт `3000`, а `api.example.com` на порт `5001`. Готовый пример для Caddy есть в разделе [Reverse proxy и TLS](/ru/self-hosting/reverse-proxy-tls/).

Закройте порты `3000` и `5001` снаружи в файрволе хостинг-провайдера. Docker публикует порты в обход обычных правил `ufw` на самом сервере.

### 4. Запустите

```bash
docker compose -f docker-compose.community.yml -f docker-compose.production.yml up --build -d
```

Проверьте API: `curl https://api.example.com/health/ready` отвечает, когда база данных доступна.

### 5. Сразу создайте админа

Откройте сайт и пройдите экран настройки сразу после первого запуска. **Пока нет первой учётной записи персонала, админом станет тот, кто зарегистрируется первым.** Если сделать это сразу не получается, закройте сайт от чужих адресов.

Затем [настройте почту, хранилище и брендинг](/ru/self-hosting/post-deploy-configuration/) и организуйте [резервное копирование](/ru/self-hosting/backups/).

## Что в compose-файле

`docker/docker-compose.community.yml` описывает три сервиса и два тома:

| Сервис | Образ или сборка | Порт | Примечания |
|--------|------------------|------|------------|
| `postgres` | `postgres:16-alpine` | внутренний | По умолчанию пользователь, пароль и база называются `cosmiclms` |
| `api` | Сборка из `docker/Dockerfile.community` (target `api`) | `5001` | Ждёт здоровой базы данных. Проверка состояния опрашивает `GET /health` |
| `web` | Сборка из того же Dockerfile (target `web`) | `3000` | Standalone-сервер Next.js |

| Том | Содержимое |
|-----|------------|
| `cosmic_pgdata` | База данных |
| `cosmic_secrets` | Сгенерированный `JWT_SECRET`, если вы не задали свой |

При каждом запуске контейнер `api`:

1. Берёт `JWT_SECRET` из окружения. Если его нет, генерирует и хранит в томе `cosmic_secrets`.
2. Выполняет `prisma db push`, создавая или обновляя таблицы. Если изменение приведёт к потере данных, останавливается и пишет причину.
3. Запускает API.

Все переменные перечислены в разделе [переменные окружения](/ru/self-hosting/environment-variables/).

## Смена портов

Отредактируйте `ports:` в compose-файле, например `"8080:3000"`. Если сайт работает без reverse proxy, измените соответственно `NEXT_PUBLIC_API_URL`, `ALLOWED_ORIGINS` и `APP_URL` и пересоберите с `--build`.
