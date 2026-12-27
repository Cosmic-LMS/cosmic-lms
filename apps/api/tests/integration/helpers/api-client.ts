// HTTP client helper for integration tests

export const createApiClient = (baseUrl: string) => {
  const makeRequest = async (endpoint: string, options: RequestInit = {}) => {
    return fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
  }

  return { makeRequest }
}

