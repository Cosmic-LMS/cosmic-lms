import { describe, it, expect, afterEach } from 'bun:test'
import { registerErrorReporter, reportError } from '../../src/lib/error-reporting'

describe('error reporting hook', () => {
  afterEach(() => registerErrorReporter(null))

  it('does nothing without a registered reporter', () => {
    expect(() => reportError(new Error('x'))).not.toThrow()
  })

  it('forwards the error and context to the registered reporter', () => {
    const calls: unknown[][] = []
    registerErrorReporter((error, context) => calls.push([error, context]))
    const error = new Error('boom')
    reportError(error, { method: 'POST', path: '/x' })
    expect(calls).toEqual([[error, { method: 'POST', path: '/x' }]])
  })

  it('never throws when the reporter itself fails', () => {
    registerErrorReporter(() => {
      throw new Error('reporter broken')
    })
    expect(() => reportError(new Error('boom'))).not.toThrow()
  })
})
