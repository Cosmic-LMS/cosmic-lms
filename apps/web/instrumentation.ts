// Cloud Edition extension point for monitoring/instrumentation
export async function register() {
  try {
    const cloud = await import('@cloud/web/instrumentation')
    await cloud.register?.()
  } catch {
    // Community edition - no cloud instrumentation
  }
}

export async function onRequestError(...args: Parameters<typeof import('@cloud/web/instrumentation').onRequestError>) {
  try {
    const cloud = await import('@cloud/web/instrumentation')
    await cloud.onRequestError?.(...args)
  } catch {
    // Community edition
  }
}
