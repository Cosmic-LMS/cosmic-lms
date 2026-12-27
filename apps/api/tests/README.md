# Tests Structure

This directory contains all tests for the API.

## Structure

```
tests/
├── config/              # Shared test configuration and utilities
│   └── env-loader.ts   # Common .env file loader
├── integration/        # Integration tests (require database)
│   ├── helpers/        # Test helpers and utilities
│   │   ├── api-client.ts    # Base HTTP client
│   │   ├── auth-client.ts   # Auth-specific API client
│   │   ├── assertions.ts    # Assertion helpers
│   │   ├── types.ts         # Shared types
│   │   └── index.ts         # Re-exports
│   ├── setup.ts        # Integration test setup
│   └── *.test.ts       # Integration test files
├── unit/               # Unit tests (no database required)
│   └── *.test.ts       # Unit test files
└── setup.ts            # Global test setup (auto-loaded by Bun)

```

## Running Tests

### Unit Tests
```bash
bun test tests/unit
```

### Integration Tests
```bash
# Requires TEST_DATABASE_URL environment variable
export TEST_DATABASE_URL="postgresql://user:password@host:port/database"
bun test tests/integration
```

### All Tests
```bash
bun test
```

## Test Helpers

### Integration Test Helpers

Located in `tests/integration/helpers/`:

- **`createAuthClient(baseUrl)`** - Creates an auth API client with methods:
  - `registerUser(data)` - Register a new user
  - `loginUser(data)` - Login a user
  - `deleteUser(email)` - Delete a user
  - `makeRequest(endpoint, options)` - Make custom HTTP requests

- **`expectAuthSuccess(data, expectedEmail?)`** - Assert successful auth response

### Environment Loading

- **Unit tests**: Use `tests/setup.ts` (auto-loaded, doesn't overwrite existing env vars)
- **Integration tests**: Use `loadEnvFileForIntegration()` (overwrites existing env vars)

## Adding New Tests

### Unit Test Example
```typescript
import { describe, it, expect } from 'bun:test'
// tests/setup.ts is auto-loaded

describe('My feature', () => {
  it('should work', () => {
    expect(true).toBe(true)
  })
})
```

### Integration Test Example
```typescript
import { loadEnvFileForIntegration, createTestApp, startTestServer } from './setup'
import { createAuthClient } from './helpers'

loadEnvFileForIntegration()

let baseUrl: string
let authClient: ReturnType<typeof createAuthClient>

beforeAll(async () => {
  const app = createTestApp([{ path: '/auth', handler: authRoutes }])
  const result = startTestServer(app, 5002)
  baseUrl = result.baseUrl
  authClient = createAuthClient(baseUrl)
})

describe('My API', () => {
  it('should work', async () => {
    const response = await authClient.registerUser({ email: 'test@example.com', password: 'pass123' })
    expect(response.status).toBe(201)
  })
})
```

