/**
 * The cloud billing screen, as a school on a paid plan sees it.
 *
 * Included because the plan page is part of what a buyer is deciding about —
 * and an admin who opens Billing to a red error learns something untrue about
 * the product. Nothing here can spend money: every action (checkout, portal,
 * changing tier) falls through to the demo's standard refusal, and what is
 * shown is one invented month of usage.
 *
 * Prices are in cents, and there is no overage, as in the real plans API.
 * The numbers are consistent with each other on purpose: percentages are
 * computed from the byte counts, not typed in beside them.
 */
const GB = 1024 ** 3

const STORAGE_LIMIT = 100 * GB
const BANDWIDTH_LIMIT = 2000 * GB
const STORAGE_USED = 31 * GB
const BANDWIDTH_USED = 412 * GB

function percent(used: number, limit: number): number {
  return Math.round((used / limit) * 100)
}

function periodEnd(): string {
  const date = new Date()
  date.setMonth(date.getMonth() + 1, 1)
  date.setHours(0, 0, 0, 0)
  return date.toISOString()
}

function periodStart(): string {
  const date = new Date()
  date.setDate(1)
  date.setHours(0, 0, 0, 0)
  return date.toISOString()
}

export function demoSubscription() {
  return {
    tier: 'pro',
    status: 'active',
    currentPeriodEnd: periodEnd(),
    hasSubscription: true,
    extraUsageEnabled: false,
    extraUsageStatus: null,
    limits: {
      storage: '100 GB',
      bandwidth: '2 TB',
      storageBytes: STORAGE_LIMIT,
      bandwidthBytes: BANDWIDTH_LIMIT,
    },
    pricing: { monthlyPriceCents: 3900, overagePerGbCents: 0 },
  }
}

// Plans have hard limits, so the page must not offer paid extra usage. Without
// this block it assumes an older provider that did.
const DEMO_BILLING = {
  driver: 'lemonsqueezy',
  configured: true,
  capabilities: {
    billingEnabled: true,
    checkout: true,
    checkoutMode: 'overlay',
    changePlan: true,
    manageSubscription: true,
    usageBilling: false,
    cancelInApp: false,
    storagePacks: false,
    storagePackSizes: [],
    storagePacksInApp: false,
  },
}

export function demoPlans() {
  return {
    billing: DEMO_BILLING,
    plans: [
      {
        tier: 'free',
        name: 'Free',
        priceMonthly: 0,
        storage: '1 GB',
        bandwidth: '10 GB',
        storageBytes: GB,
        bandwidthBytes: 10 * GB,
        overagePerGbCents: 0,
      },
      {
        tier: 'indie',
        name: 'Indie',
        priceMonthly: 1000,
        storage: '20 GB',
        bandwidth: '250 GB',
        storageBytes: 20 * GB,
        bandwidthBytes: 250 * GB,
        overagePerGbCents: 0,
      },
      {
        tier: 'pro',
        name: 'Pro',
        priceMonthly: 3900,
        storage: '100 GB',
        bandwidth: '2 TB',
        storageBytes: STORAGE_LIMIT,
        bandwidthBytes: BANDWIDTH_LIMIT,
        overagePerGbCents: 0,
      },
    ],
  }
}

export function demoUsage() {
  return {
    storage: {
      used: STORAGE_USED,
      limit: STORAGE_LIMIT,
      percent: percent(STORAGE_USED, STORAGE_LIMIT),
      overageGb: 0,
    },
    bandwidth: {
      used: BANDWIDTH_USED,
      limit: BANDWIDTH_LIMIT,
      percent: percent(BANDWIDTH_USED, BANDWIDTH_LIMIT),
      overageGb: 0,
    },
    estimatedOverageChargeCents: 0,
    withinLimits: true,
  }
}

export function demoDetailedUsage() {
  // Video dominates both figures, which is what a school actually sees.
  const videoStorage = Math.round(STORAGE_USED * 0.82)
  const videoBandwidth = Math.round(BANDWIDTH_USED * 0.91)

  return {
    tier: 'pro',
    tierLimits: {
      storageBytes: STORAGE_LIMIT,
      bandwidthBytes: BANDWIDTH_LIMIT,
      storageDisplay: '100 GB',
      bandwidthDisplay: '2 TB',
    },
    totalStorageBytes: STORAGE_USED,
    totalBandwidthBytes: BANDWIDTH_USED,
    storageUsagePercent: percent(STORAGE_USED, STORAGE_LIMIT),
    bandwidthUsagePercent: percent(BANDWIDTH_USED, BANDWIDTH_LIMIT),
    files: {
      storageBytes: STORAGE_USED - videoStorage,
      bandwidthBytes: BANDWIDTH_USED - videoBandwidth,
      count: 148,
    },
    video: { storageBytes: videoStorage, bandwidthBytes: videoBandwidth, count: 26 },
    overage: { storageGb: 0, bandwidthGb: 0, totalUnits: 0, estimatedChargeCents: 0 },
    periodStart: periodStart(),
    periodEnd: periodEnd(),
  }
}
