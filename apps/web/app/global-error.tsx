'use client';

import { useEffect, useState } from 'react';

// Cloud Edition extension point for error reporting
async function reportError(error: Error & { digest?: string }) {
  try {
    const cloud = await import('@cloud/web/error-reporting');
    cloud.reportError?.(error);
  } catch {
    // Community edition
  }
}

const translations = {
  en: {
    title: 'Critical Error',
    description:
      'The application encountered a critical error and cannot continue.',
    reloadApp: 'Reload Application',
    returnToHome: 'Return to Home',
    errorReference: 'Error Reference:',
  },
  ru: {
    title: 'Критическая ошибка',
    description:
      'Приложение столкнулось с критической ошибкой и не может продолжить работу.',
    reloadApp: 'Перезагрузить приложение',
    returnToHome: 'Вернуться на главную',
    errorReference: 'Код ошибки:',
  },
} as const;

type Locale = keyof typeof translations;

function getLocaleFromCookie(): Locale {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie.match(/NEXT_LOCALE=([^;]+)/);
  const locale = match?.[1];
  return locale === 'ru' ? 'ru' : 'en';
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale, setLocale] = useState<Locale>('en');

  useEffect(() => {
    setLocale(getLocaleFromCookie());
    reportError(error);
  }, [error]);

  const t = translations[locale];

  return (
    <html lang={locale}>
      <body className="bg-[#0a0a0f]">
        <div className="min-h-screen flex items-center justify-center px-4">
          <div className="text-center max-w-md">
            {/* Critical Error Visual */}
            <div className="mb-8">
              <div className="w-24 h-24 mx-auto rounded-full bg-red-500/10 flex items-center justify-center mb-4">
                <svg
                  className="w-12 h-12 text-red-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <h1 className="text-3xl font-bold text-white mb-2">{t.title}</h1>
              <p className="text-gray-400">{t.description}</p>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-4">
              <button
                onClick={reset}
                className="w-full px-6 py-3 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-medium hover:opacity-90 transition-opacity"
              >
                {t.reloadApp}
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- global-error may not have access to Next.js router */}
              <a
                href="/"
                className="w-full px-6 py-3 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors text-center"
              >
                {t.returnToHome}
              </a>
            </div>

            {/* Error ID */}
            {error.digest && (
              <p className="mt-6 text-xs text-gray-600">
                {t.errorReference} {error.digest}
              </p>
            )}
          </div>
        </div>
      </body>
    </html>
  );
}
