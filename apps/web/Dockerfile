# ---- Web Service ----
# Root Directory in Railway: "/"
# Set variable: RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile

# === Build stage: Node.js for compatible native modules ===
FROM node:22-slim AS builder
WORKDIR /app

# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*

# Install Bun for fast package install
RUN npm i -g bun

ARG GH_TOKEN
# JSON array of {repo, dir, branch} objects for optional private packages.
# Packages missing at build time are stubbed and resolved to empty modules.
# Example: [{"repo":"Org/repo","dir":"packages/foo","branch":"main"}]
ARG PRIVATE_PACKAGES=[]
# Clone private packages (if GH_TOKEN is set), otherwise create stubs.
# NOTE: this layer is cached by BuildKit on the ARG values alone — a submodule
# that moved on its branch does NOT invalidate it. Pass a changing value (e.g. a
# commit SHA) through PRIVATE_PACKAGES and reference it in this RUN if you build
# this Dockerfile in a cached environment. Production does not: it builds
# Dockerfile.hybrid (KulacTM/cosmic-hybrid-build), which clones submodules in CI.
RUN if [ -n "$GH_TOKEN" ]; then \
      git config --global url."https://${GH_TOKEN}@github.com/".insteadOf "https://github.com/"; \
      echo "$PRIVATE_PACKAGES" | sed 's/\[//;s/\]//;s/},{/}\n{/g' | while IFS= read -r entry; do \
        [ -z "$entry" ] && continue; \
        repo=$(echo "$entry" | sed 's/.*"repo":"\([^"]*\)".*/\1/'); \
        dir=$(echo "$entry" | sed 's/.*"dir":"\([^"]*\)".*/\1/'); \
        branch=$(echo "$entry" | sed 's/.*"branch":"\([^"]*\)".*/\1/'); \
        git clone --depth 1 --branch "$branch" "https://github.com/${repo}.git" "$dir" || true; \
      done; \
      git config --global --remove-section url."https://${GH_TOKEN}@github.com/" 2>/dev/null; \
      rm -f ~/.gitconfig; \
    fi

# Copy workspace manifests for dependency install (layer cache)
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/

RUN bun install

# Drop geoip-lite's city databases (~104 MB). /login only needs country lookups,
# and the library falls back to the country DBs when the city ones are absent.
RUN find /app -path '*/geoip-lite/data/geoip-city*.dat' -delete

# Copy application source
COPY apps/web apps/web

# Build Next.js (outputs standalone to .next/standalone/)
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN bun run --cwd apps/web build

# === Runtime stage: minimal Node.js image ===
# Avoids Bun mimalloc memory fragmentation (oven-sh/bun#27514)
FROM node:22-slim AS runner
WORKDIR /app

# Copy standalone server (monorepo layout preserved)
COPY --from=builder /app/apps/web/.next/standalone ./

# Copy static assets and public files (not included in standalone)
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
EXPOSE 3000

CMD ["node", "apps/web/server.js"]
