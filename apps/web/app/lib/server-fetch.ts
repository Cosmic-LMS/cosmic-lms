/**
 * `fetch` for server code — route handlers and server components.
 *
 * Next wraps the global fetch in a dedupe layer that tees every GET response
 * body and parks the spare branch in a cache nobody reads. Under Node a
 * FinalizationRegistry cancels that branch later; under Bun it stays pinned for
 * good, together with the request's async context and everything rendered in
 * it — that was the frontend's per-request memory leak.
 *
 * Next skips the dedupe layer for any request carrying a signal, so every
 * server-side fetch goes out with one. The signal never fires: timeouts stay as
 * they were (uploads are proxied through here). Repeat calls within a render
 * are still collapsed by React cache() in the *.server.ts helpers.
 */
export function serverFetch(input: string | URL, init: RequestInit = {}) {
  return fetch(input, { ...init, signal: init.signal ?? new AbortController().signal })
}
