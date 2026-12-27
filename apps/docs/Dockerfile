# Docs site: builds the Markdown pages with Astro Starlight, serves plain files with Caddy.
# Build context is this folder (Railway: Root Directory = /apps/docs), so the site
# does not depend on the rest of the monorepo or on the private packages.
FROM node:22-slim AS build
WORKDIR /src
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/dist /srv
