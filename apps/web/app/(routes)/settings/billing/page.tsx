'use client'

/**
 * Billing Settings Page Route
 *
 * Wrapper that loads the billing page from cloud module and provides translations.
 * Shows fallback UI when cloud edition is not enabled.
 */

import React from 'react'
import { CloudOff } from 'lucide-react'
import { useTranslations, useLocale } from 'next-intl'
import { loadCloudComponent, isCloudEditionEnabled } from '@/app/utils/load-cloud-component'
import { buildBillingLabels } from './billing-labels'

const BillingSettingsPage = loadCloudComponent('billing/BillingSettingsPage', { ssr: false })

export default function BillingSettingsRoute() {
  const t = useTranslations('billing')
  const locale = useLocale()

  if (!isCloudEditionEnabled()) {
    return (
      <div className="min-h-screen bg-[var(--cosmic-bg)] flex items-center justify-center p-4">
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-8 text-center max-w-md">
          <CloudOff className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Cloud Edition Required</h2>
          <p className="text-slate-400">
            Billing features are only available in the Cloud Edition (as you don&apos;t need to pay us anything in community version).
          </p>
        </div>
      </div>
    )
  }

  const labels = buildBillingLabels(t, locale)

  return <BillingSettingsPage labels={labels} />
}
