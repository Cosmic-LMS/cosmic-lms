// Test setup for Web app
// Import mocks FIRST before any other imports
import './mocks/next'
import './mocks/icons'

import { Window } from 'happy-dom'
import { beforeAll, afterAll } from 'bun:test'

// Setup DOM environment for React Testing Library
const window = new Window({
  url: 'http://localhost:3000',
  settings: {
    disableJavaScriptFileLoading: true,
    disableJavaScriptEvaluation: false,
    disableCSSFileLoading: true,
  }
})

// Add ResizeObserver mock for recharts and other libraries
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as any
}

// Patch: happy-dom doesn't populate built-in error constructors in Bun's VM context
// See: https://github.com/capricorn86/happy-dom/issues/1762
const builtinErrors = ['SyntaxError', 'TypeError', 'RangeError', 'ReferenceError', 'EvalError', 'URIError', 'Error'] as const
for (const name of builtinErrors) {
  if (!(window as any)[name]) {
    ;(window as any)[name] = globalThis[name]
  }
}

// Make DOM APIs available globally - MUST be done synchronously before any other imports
// @ts-expect-error - DOM globals assignment for test environment
globalThis.window = window
// @ts-expect-error - DOM globals assignment for test environment
globalThis.document = window.document
// @ts-expect-error - DOM globals assignment for test environment
globalThis.HTMLElement = window.HTMLElement
// @ts-expect-error - DOM globals assignment for test environment
globalThis.Element = window.Element
// @ts-expect-error - DOM globals assignment for test environment
globalThis.Node = window.Node
// @ts-expect-error - DOM globals assignment for test environment
globalThis.navigator = window.navigator
// @ts-expect-error - DOM globals assignment for test environment
globalThis.location = window.location
// @ts-expect-error - DOM globals assignment for test environment
globalThis.getComputedStyle = window.getComputedStyle.bind(window)

// Storage APIs used by components (e.g. VideoPlayer persists settings)
for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (typeof (globalThis as any)[name] === 'undefined') {
    ;(globalThis as any)[name] = (window as any)[name]
  }
}

// Event constructors must come from happy-dom: Bun's native Event/CustomEvent are
// rejected by happy-dom's EventTarget.dispatchEvent ("parameter 1 is not of type 'Event'")
for (const name of ['Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent'] as const) {
  ;(globalThis as any)[name] = (window as any)[name]
}

// Ensure document.body exists for React Testing Library
if (!window.document.body) {
  const body = window.document.createElement('body')
  window.document.appendChild(body)
}

// happy-dom rejects Animation.finished with AbortError when motion cancels a native
// (WAAPI) animation on unmount. Bun reports that as an "unhandled error between
// tests" and fails the whole run, so hide WAAPI and let motion use its JS fallback.
delete (window as any).Element.prototype.animate

beforeAll(() => {
  // @ts-expect-error - NODE_ENV can be set in test environment
  process.env.NODE_ENV = 'test'
})

afterAll(() => {
  // Cleanup if needed
})

