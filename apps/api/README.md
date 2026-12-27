# CosmicLMS API

Backend API for CosmicLMS built with Hono and Bun.

## Setup

1. Install dependencies:
```bash
bun install
```

2. Set up environment variables:
```bash
cp .env.example .env
```

Update `DATABASE_URL` in `.env` with your PostgreSQL connection string.

3. Sync Prisma schema with database (if needed):
```bash
bun run db:generate
```

Note: If you encounter issues with `db:push` due to triggers or constraints, use `prisma db pull` to sync the schema with your existing database structure.

## Development

Run the development server:
```bash
bun run dev
```

The API will be available at `http://localhost:5001`

## API Endpoints

### Authentication

- `POST /auth/register` - Register a new user
- `POST /auth/login` - Login user

## Environment Variables

### Required (All variables must be set - no defaults!)

- `DATABASE_URL` - PostgreSQL connection string
  - Format: `postgresql://user:password@host:port/database`
  - Example: `postgresql://postgres:password@localhost:5432/railway`

- `JWT_SECRET` - Secret key for JWT token signing
  - **Must be at least 32 characters long**
  - **Must be random and secure** (never commit to git!)
  - Generate with: `openssl rand -base64 32`
  - Or: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

- `PORT` - Server port number
  - Must be a valid integer
  - Example: `PORT=5001`

- `ALLOWED_ORIGINS` - Comma-separated list of allowed CORS origins
  - Format: Comma-separated URLs (no spaces)
  - Example: `ALLOWED_ORIGINS="http://localhost:3000,https://yourdomain.com"`

**Important**: If any required variable is missing, the server will fail to start with a clear error message.
