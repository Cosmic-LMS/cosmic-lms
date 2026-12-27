import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations('errors.notFound');

  return (
    <div className="min-h-screen bg-cosmic-bg flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        {/* 404 Visual */}
        <div className="mb-8">
          <div className="text-8xl font-bold bg-gradient-to-r from-indigo-500 to-purple-500 bg-clip-text text-transparent">
            {t('code')}
          </div>
          <div className="mt-2 text-xl text-slate-400">{t('title')}</div>
        </div>

        {/* Description */}
        <p className="text-slate-500 mb-8">{t('description')}</p>

        {/* Actions */}
        <div className="flex justify-center">
          <Link
            href="/dashboard"
            className="px-6 py-3 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-medium hover:opacity-90 transition-opacity"
          >
            {t('goToDashboard')}
          </Link>
        </div>

        {/* Decorative Elements */}
        <div className="mt-16 flex justify-center gap-2">
          <div className="w-2 h-2 rounded-full bg-indigo-500/50 animate-pulse" />
          <div className="w-2 h-2 rounded-full bg-purple-500/50 animate-pulse delay-100" />
          <div className="w-2 h-2 rounded-full bg-indigo-500/50 animate-pulse delay-200" />
        </div>
      </div>
    </div>
  );
}
