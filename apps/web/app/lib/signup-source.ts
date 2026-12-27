/**
 * Where a visitor came from, remembered until they register a school.
 *
 * First touch wins: whoever sent the visitor here is on the first page they
 * open, and it is gone from the URL by the time they reach the form. It lives in
 * sessionStorage rather than a cookie — it dies with the tab, and it leaves the
 * browser only as part of a submitted school registration.
 */
export interface SignupSource {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  /** Host of the site that linked here, never the full address. */
  referrer?: string
}

const STORAGE_KEY = 'signup_source'

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname || undefined
  } catch {
    return undefined
  }
}

/**
 * Read the source off an entry URL and the browser's referrer. The landing
 * passes on what it saw as utm_* and `ref`; without them the referrer is what
 * is left. A referrer on our own host is navigation, not a source.
 */
export function detectSignupSource(href: string, referrer: string): SignupSource | null {
  const url = new URL(href)
  const param = (name: string) => url.searchParams.get(name)?.trim() || undefined
  const referrerHost = hostOf(referrer)

  const source: SignupSource = {
    utmSource: param('utm_source'),
    utmMedium: param('utm_medium'),
    utmCampaign: param('utm_campaign'),
    referrer: param('ref') ?? (referrerHost === url.hostname ? undefined : referrerHost),
  }
  return Object.values(source).some(Boolean) ? source : null
}

export function captureSignupSource(): void {
  try {
    if (sessionStorage.getItem(STORAGE_KEY)) return
    const source = detectSignupSource(window.location.href, document.referrer)
    if (source) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(source))
  } catch {
    // Storage can be blocked. Not knowing the source must never cost a signup.
  }
}

export function readSignupSource(): SignupSource | undefined {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    return stored ? (JSON.parse(stored) as SignupSource) : undefined
  } catch {
    return undefined
  }
}
