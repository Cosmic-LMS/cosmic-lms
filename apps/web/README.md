This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load Inter, a custom Google Font.

## Localization

The project uses [next-intl](https://next-intl-docs.vercel.app/) for internationalization.

### Supported Languages
- English (`en`) - default
- Russian (`ru`)

### Usage

All pages are located directly in the `app/` directory. The locale is automatically detected by middleware from the browser's `Accept-Language` header and stored in a cookie. No URL prefix is used.

To use translations in components:

```tsx
import { useTranslations } from 'next-intl'

export default function MyComponent() {
  const t = useTranslations('common')
  
  return <h1>{t('appName')}</h1>
}
```

### Adding Translations

1. Add translation keys to `messages/en.json` and `messages/ru.json`
2. Use `useTranslations('namespace')` hook in components
3. Access nested keys with dot notation: `t('auth.login.title')`

### Routes

- `/` - Automatically uses English (default) or Russian based on browser language
- `/login`, `/register`, `/dashboard` - All routes work without locale prefix
- Locale is determined automatically by middleware and stored in cookie `NEXT_LOCALE`
- URLs are clean - no `/en` or `/ru` prefixes

