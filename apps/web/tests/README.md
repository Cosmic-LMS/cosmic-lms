# Tests Structure

This directory contains all tests for the Web application.

## Structure

```
tests/
├── e2e/                    # End-to-end tests (Playwright)
│   ├── pages/              # Page Object classes
│   │   ├── BasePage.ts     # Base page class
│   │   ├── HomePage.ts     # Home page object
│   │   ├── AuthPage.ts     # Auth page object (login/register)
│   │   ├── DashboardPage.ts # Dashboard page object
│   │   └── index.ts        # Re-exports
│   ├── helpers/            # E2E test helpers
│   │   ├── api-client.ts   # Base API client
│   │   ├── auth-client.ts  # Auth-specific API client
│   │   └── index.ts        # Re-exports
│   └── *.e2e.ts           # E2E test files
├── unit/                   # Unit tests (Bun + React Testing Library)
│   └── components/         # Component tests
│       └── *.test.tsx      # Component test files
└── setup.ts                # Global test setup (auto-loaded by Bun)

```

## Running Tests

### Unit Tests
```bash
bun test tests/unit
```

### E2E Tests
```bash
# Requires NEXT_PUBLIC_API_URL environment variable
export NEXT_PUBLIC_API_URL="http://localhost:5001"
bun test tests/e2e
# or with Playwright directly
npx playwright test
```

**Note**: E2E tests can run against an already running server (dev or prod). 
If you have `bun run start` running, Playwright will reuse the existing server 
instead of starting a new one.

### All Tests
```bash
bun run test
```

## Test Helpers

### Page Objects (E2E Tests)

Located in `tests/e2e/pages/` - Full Page Object Pattern implementation:

#### BasePage
Abstract base class with common functionality:
- `goto()` - Navigate to page
- `waitForLoad()` - Wait for page to load
- `getTitle()` - Get page title element
- `getLanguageSwitcher()` - Get language switcher button
- `getHomeLink()` - Get home link element
- `goToHome()` - Navigate to home page

#### AuthPage
Unified page object for both login and register pages (they share the same `AuthLayout`).

**Constructor**: `new AuthPage(page, pageType?)` where `pageType` is `'login'` or `'register'` (auto-detected from URL if not provided)

- **Page Type Methods**: 
  - `getPageType()` - Get current page type
  - `isLoginPage()` - Check if this is login page
  - `isRegisterPage()` - Check if this is register page

- **Elements**: 
  - `getEmailInput()`, `getPasswordInput()`, `getSubmitButton()`, `getAlternateLink()`
  - `getFirstNameInput()`, `getLastNameInput()` - Only available on register page

- **Actions**: 
  - `fillForm(email, password, options?)` - Fill form (supports firstName/lastName for register)
  - `submit()` - Submit form
  - `login(email, password)` - Perform login (only on login page), returns `DashboardPage` or `AuthPage`
  - `register(email, password, options?)` - Perform registration (only on register page), returns `AuthPage`
  - `switchToLogin()` - Switch to login page
  - `switchToRegister()` - Switch to register page
  - `hasRequiredValidation()` - Check if form has required validation

#### HomePage
- **Actions**:
  - `goToLogin()` - Navigate to login page
  - `goToRegister()` - Navigate to register page

#### DashboardPage
- **Actions**:
  - `isAuthenticated()` - Check if user is authenticated

### API Helpers

Located in `tests/e2e/helpers/`:

- **`createApiClient()`** - Creates a base API client
- **`createAuthClient()`** - Creates an auth API client with methods:
  - `registerUser(email, password)` - Register a test user
  - `deleteUser(email)` - Delete a test user

### Backward Compatibility

Legacy functions are still available:
- `registerTestUser(email, password)` - Alias for `authClient.registerUser()`
- `deleteTestUser(email)` - Alias for `authClient.deleteUser()`

## Adding New Tests

### Unit Test Example
```typescript
import '../setup'
import { describe, it, expect } from 'bun:test'
import { render } from '@testing-library/react'
import { MyComponent } from '../../../app/components/MyComponent'

describe('MyComponent', () => {
  it('should render', () => {
    const { container } = render(<MyComponent />)
    expect(container).toBeDefined()
  })
})
```

### E2E Test Example
```typescript
import { test, expect } from '@playwright/test'
import { AuthPage, DashboardPage } from './pages'
import { registerTestUser, deleteTestUser } from './helpers'

test.describe('My Feature', () => {
  test('should work', async ({ page }) => {
    // Create AuthPage for login
    const authPage = new AuthPage(page, 'login')
    await authPage.goto()
    await authPage.waitForLoad()
    
    const email = 'test@example.com'
    await registerTestUser(email, 'password123')
    
    try {
      // Perform login - returns DashboardPage on success
      const resultPage = await authPage.login(email, 'password123')
      
      if (resultPage instanceof DashboardPage) {
        // Login successful
        await expect(page).not.toHaveURL(/.*login/)
      }
    } finally {
      await deleteTestUser(email)
    }
  })
  
  test('should switch between login and register', async ({ page }) => {
    const authPage = new AuthPage(page, 'login')
    await authPage.goto()
    
    // Switch to register
    const registerPage = await authPage.switchToRegister()
    expect(registerPage.isRegisterPage()).toBe(true)
    
    // Switch back to login
    const loginPage = await registerPage.switchToLogin()
    expect(loginPage.isLoginPage()).toBe(true)
  })
})
```

## Test Setup

The `setup.ts` file automatically:
- Configures happy-dom for DOM environment
- Sets up global DOM APIs for React Testing Library
- Configures test environment variables

This file is auto-loaded by Bun when running tests.

