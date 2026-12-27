#!/bin/sh
set -e

# The secret lives in its own directory so docker-compose can mount a named
# volume there (a volume cannot be mounted on a single file). Without the volume
# it is lost when the container is recreated and every user is logged out.
JWT_SECRET_FILE="${JWT_SECRET_FILE:-/app/secrets/jwt_secret}"
mkdir -p "$(dirname "$JWT_SECRET_FILE")"

# Auto-generate JWT_SECRET if not set (convenient for first run).
# Persists to file so sessions survive container restarts and recreation.
if [ -z "$JWT_SECRET" ]; then
  if [ -s "$JWT_SECRET_FILE" ] && [ "$(wc -c < "$JWT_SECRET_FILE")" -ge 32 ]; then
    export JWT_SECRET=$(cat "$JWT_SECRET_FILE")
    echo "Using persisted JWT_SECRET from $JWT_SECRET_FILE"
  else
    # 32 random bytes, base64 = 44 chars (the API requires at least 32)
    export JWT_SECRET=$(bun -e "console.log(require('crypto').randomBytes(32).toString('base64'))")
    (umask 077; echo "$JWT_SECRET" > "$JWT_SECRET_FILE")
    echo "Generated random JWT_SECRET and saved to $JWT_SECRET_FILE"
    echo "For production, set JWT_SECRET explicitly: openssl rand -base64 32"
  fi
fi

echo "Running database migrations..."
cd /app/apps/api
bunx prisma db push
echo "Database ready"

echo "Starting API server..."
exec bun run src/index.ts
