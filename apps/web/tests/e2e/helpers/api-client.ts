// API client for E2E tests

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '')

function ensureApiUrl() {
  if (!API_URL) {
    throw new Error('NEXT_PUBLIC_API_URL must be defined to run E2E tests')
  }
  return API_URL
}

function buildUrl(path: string) {
  const baseUrl = ensureApiUrl()
  return `${baseUrl}${path}`
}

export const createApiClient = () => {
  const makeRequest = async (endpoint: string, options: RequestInit = {}) => {
    return fetch(buildUrl(endpoint), {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
  }

  return { makeRequest }
}

