import { describe, it, expect } from 'bun:test'
import { detectSignupSource } from '@/app/lib/signup-source'

const APP = 'https://app.cosmiclms.app'

describe('detectSignupSource', () => {
  it('reads what the landing hands over, preferring it to the landing as referrer', () => {
    expect(
      detectSignupSource(
        `${APP}/register?utm_source=chatgpt.com&utm_medium=chat&utm_campaign=x&ref=chatgpt.com`,
        'https://cosmiclms.app/',
      ),
    ).toEqual({ utmSource: 'chatgpt.com', utmMedium: 'chat', utmCampaign: 'x', referrer: 'chatgpt.com' })
  })

  it('falls back to the host of the linking site, without path or query', () => {
    expect(detectSignupSource(`${APP}/register`, 'https://www.google.com/search?q=private')?.referrer)
      .toBe('www.google.com')
  })

  it('knows nothing about a direct visit or navigation within the app', () => {
    expect(detectSignupSource(`${APP}/register`, '')).toBeNull()
    expect(detectSignupSource(`${APP}/register/school`, `${APP}/register`)).toBeNull()
    expect(detectSignupSource(`${APP}/register?utm_source=%20`, 'not a url')).toBeNull()
  })
})
