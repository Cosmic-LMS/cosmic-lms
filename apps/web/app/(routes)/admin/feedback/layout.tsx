import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getServerBranding } from '@/app/lib/branding.server'

export async function generateMetadata(): Promise<Metadata> {
  const [t, branding] = await Promise.all([
    getTranslations('feedback.page'),
    getServerBranding(),
  ])
  return { title: `${t('title')} — ${branding.schoolName}` }
}

export default function AdminFeedbackLayout({ children }: { children: React.ReactNode }) {
  return children
}
