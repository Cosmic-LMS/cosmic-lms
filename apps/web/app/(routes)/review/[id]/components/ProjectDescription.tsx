'use client'

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { withSafeMarkdown } from '@/app/lib/safe-markdown'

const MDPreview = dynamic(() => import('@uiw/react-md-editor').then(mod => withSafeMarkdown(mod.default.Markdown)), {
  ssr: false,
  loading: () => <div className="h-16 bg-slate-800/30 rounded animate-pulse" />
})

interface ProjectDescriptionProps {
  description: string
}

export function ProjectDescription({ description }: ProjectDescriptionProps) {
  const t = useTranslations('assignments')

  if (!description) return null

  return (
    <details className="group">
      <summary className="flex items-center gap-2 cursor-pointer text-slate-300 hover:text-white transition-colors">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-600 bg-slate-700/50 text-xs group-open:rotate-45 transition-transform">
          +
        </span>
        {t('taskDescription')}
      </summary>
      <div className="mt-4 pt-4 border-t border-slate-700/50">
        <div className="text-slate-300 text-sm prose prose-sm prose-invert max-w-none">
          <MDPreview source={description} />
        </div>
      </div>
    </details>
  )
}
