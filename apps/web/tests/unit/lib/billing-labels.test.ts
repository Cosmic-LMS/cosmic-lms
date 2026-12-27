import { describe, it, expect } from 'bun:test'
import {
  buildBillingLabels,
  BILLING_PROVIDER_LABEL_KEYS,
  type BillingTranslator,
} from '../../../app/(routes)/settings/billing/billing-labels'

/** Translator over a flat set of known keys; unknown keys behave like next-intl (placeholder + has() === false). */
function translator(known: Record<string, string>): BillingTranslator & { asked: string[] } {
  const asked: string[] = []
  const t = ((key: string) => {
    asked.push(key)
    return key in known ? known[key]! : `billing.${key}`
  }) as BillingTranslator & { asked: string[] }
  t.has = (key: string) => key in known
  t.asked = asked
  return t
}

const BASE_KEYS = [
  'title', 'retry', 'backToSettings',
  'combined.title', 'combined.storage', 'combined.bandwidth', 'combined.files', 'combined.video',
  'combined.period', 'combined.of', 'combined.tier', 'combined.free', 'combined.indie', 'combined.pro',
  'plans.title', 'plans.currentPlan', 'plans.upgrade', 'plans.downgrade', 'plans.storage',
  'plans.bandwidth', 'plans.overage', 'plans.perMonth', 'plans.free', 'plans.popular',
  'overage.title', 'overage.storageOverage', 'overage.bandwidthOverage', 'overage.estimatedCharge', 'overage.withinLimits',
  'extraUsage.title', 'extraUsage.description', 'extraUsage.enableButton', 'extraUsage.enabled',
  'extraUsage.enabledDescription', 'extraUsage.pricePerGb',
]
const base = Object.fromEntries(BASE_KEYS.map((k) => [k, `T(${k})`]))

describe('buildBillingLabels', () => {
  it('passes plans.pending and every billing.provider.* label when the messages have them', () => {
    const provider = Object.fromEntries(BILLING_PROVIDER_LABEL_KEYS.map((k) => [`provider.${k}`, `P(${k})`]))
    const labels = buildBillingLabels(translator({ ...base, ...provider, 'plans.pending': 'Ожидает оплаты' }), 'ru')

    expect(labels.locale).toBe('ru')
    expect(labels.plans.pending).toBe('Ожидает оплаты')
    expect(Object.keys(labels.provider).sort()).toEqual([...BILLING_PROVIDER_LABEL_KEYS].sort())
    expect(labels.provider.manualTitle).toBe('P(manualTitle)')
    expect(labels.provider.legacyProvider).toBe('P(legacyProvider)')
  })

  it('keeps the existing labels unchanged', () => {
    const labels = buildBillingLabels(translator(base), 'en')

    expect(labels.title).toBe('T(title)')
    expect(labels.combined.pro).toBe('T(combined.pro)')
    expect(labels.plans.popular).toBe('T(plans.popular)')
    expect(labels.overage.withinLimits).toBe('T(overage.withinLimits)')
    expect(labels.extraUsage.pricePerGb).toBe('T(extraUsage.pricePerGb)')
  })

  it('omits driver labels the messages do not have, so the cloud defaults still apply', () => {
    const t = translator({ ...base, 'provider.upgradeCta': 'Upgrade plan' })
    const labels = buildBillingLabels(t, 'en')

    expect(labels.plans.pending).toBeUndefined()
    expect(labels.provider).toEqual({ upgradeCta: 'Upgrade plan' })
    // Spreading over defaults must not clobber them with undefined or placeholders
    const defaults = { manualTitle: 'Default manual title', upgradeCta: 'Default CTA' }
    expect({ ...defaults, ...labels.provider }).toEqual({ manualTitle: 'Default manual title', upgradeCta: 'Upgrade plan' })
    // and missing keys are never requested from the translator (next-intl would report them)
    expect(t.asked).not.toContain('plans.pending')
    expect(t.asked).not.toContain('provider.manualTitle')
  })
})
