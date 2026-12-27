/**
 * Builds the labels object for the cloud BillingSettingsPage from the
 * `billing` message namespace (cloud/messages/<locale>/billing.json).
 *
 * Kept separate from the route so it can be unit-tested without loading the
 * cloud module.
 */

/** The subset of next-intl's translator this builder needs. */
export interface BillingTranslator {
  (key: string): string
  has(key: string): boolean
}

/** Keys of `billing.provider.*` — billing-driver dependent UI (manual plans, over-limit, subscription management, YooKassa renewal). */
export const BILLING_PROVIDER_LABEL_KEYS = [
  'manualTitle',
  'manualDescription',
  'overLimitTitle',
  'overLimitDescription',
  'overLimitContact',
  'upgradeCta',
  'manageSubscription',
  'sendLoginEmail',
  'loginEmailSent',
  'pending',
  'legacyProvider',
  // YooKassa: renewal status / cancel / manual renewal shown in-app
  'renewalAutoOn',
  'renewalManual',
  'renewalCancelled',
  'renewalPastDue',
  'renewalOverdue',
  'cancelAutoRenew',
  'cancelConfirm',
  'renewNow',
  'autoRenewNotice',
] as const

export type BillingProviderLabelKey = (typeof BILLING_PROVIDER_LABEL_KEYS)[number]

export function buildBillingLabels(t: BillingTranslator, locale: string) {
  // Driver-related keys are newer than the rest of the namespace. Only pass the
  // ones that exist: the cloud page spreads these over its built-in defaults,
  // so a missing key must stay absent rather than become `undefined` or a
  // "billing.provider.x" placeholder.
  const optional = (key: string): string | undefined => (t.has(key) ? t(key) : undefined)

  const provider: Partial<Record<BillingProviderLabelKey, string>> = {}
  for (const key of BILLING_PROVIDER_LABEL_KEYS) {
    const value = optional(`provider.${key}`)
    if (value !== undefined) provider[key] = value
  }

  return {
    title: t('title'),
    retry: t('retry'),
    backToSettings: t('backToSettings'),
    locale,
    combined: {
      title: t('combined.title'),
      storage: t('combined.storage'),
      bandwidth: t('combined.bandwidth'),
      files: t('combined.files'),
      video: t('combined.video'),
      period: t('combined.period'),
      of: t('combined.of'),
      tier: t('combined.tier'),
      free: t('combined.free'),
      indie: t('combined.indie'),
      pro: t('combined.pro'),
    },
    plans: {
      title: t('plans.title'),
      currentPlan: t('plans.currentPlan'),
      upgrade: t('plans.upgrade'),
      downgrade: t('plans.downgrade'),
      storage: t('plans.storage'),
      bandwidth: t('plans.bandwidth'),
      overage: t('plans.overage'),
      perMonth: t('plans.perMonth'),
      free: t('plans.free'),
      popular: t('plans.popular'),
      pending: optional('plans.pending'),
    },
    overage: {
      title: t('overage.title'),
      storageOverage: t('overage.storageOverage'),
      bandwidthOverage: t('overage.bandwidthOverage'),
      estimatedCharge: t('overage.estimatedCharge'),
      withinLimits: t('overage.withinLimits'),
    },
    extraUsage: {
      title: t('extraUsage.title'),
      description: t('extraUsage.description'),
      enableButton: t('extraUsage.enableButton'),
      enabled: t('extraUsage.enabled'),
      enabledDescription: t('extraUsage.enabledDescription'),
      pricePerGb: t('extraUsage.pricePerGb'),
    },
    provider,
  }
}
