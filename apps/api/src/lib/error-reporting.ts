/**
 * Error reporting — edition-neutral hook point.
 *
 * The core knows nothing about Sentry. It calls `reportError()` wherever an
 * error turns into a 5xx response; with no reporter registered (Community
 * Edition, self-hosted) that only logs. The Cloud Edition registers a Sentry
 * reporter at boot (cloud/api → registerErrorReporter).
 */

export interface ErrorReportContext {
  method?: string
  path?: string
  [key: string]: unknown
}

export type ErrorReporter = (error: unknown, context?: ErrorReportContext) => void

let reporter: ErrorReporter | null = null

export function registerErrorReporter(next: ErrorReporter | null): void {
  reporter = next
}

/**
 * Report an error that the client only sees as a 500. Never throws: a broken
 * reporter must not turn into a second failure on the error path.
 */
export function reportError(error: unknown, context?: ErrorReportContext): void {
  if (!reporter) return
  try {
    reporter(error, context)
  } catch (reportFailure) {
    console.error('[error-reporting] reporter failed:', reportFailure)
  }
}
