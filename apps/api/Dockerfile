# ---- API Service ----
# Root Directory in Railway: "/"
# Set variable: RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile
FROM oven/bun:1 AS base
WORKDIR /app

# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*

ARG GH_TOKEN
# JSON array of {repo, dir, branch} objects for optional private packages.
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
COPY apps/api/package.json apps/api/

RUN bun install

# Copy application source
COPY apps/api apps/api

# Generate Prisma client (DATABASE_URL not needed for generate, but prisma.config.ts requires it)
RUN cd apps/api && DATABASE_URL="postgresql://placeholder:5432/placeholder" bunx prisma generate

# Production defaults: several security checks (env validation, cookie/secure
# flags, error detail) key off NODE_ENV. Override only for local debugging.
ENV NODE_ENV=production

EXPOSE 3002
CMD ["bun", "run", "--cwd", "apps/api", "src/index.ts"]
