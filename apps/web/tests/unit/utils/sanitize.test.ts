import { describe, it, expect } from 'bun:test'
import { sanitizeHtml, createSafeHtml, sanitizeCustomHtml, createSafeCustomHtml } from '@/app/utils/sanitize'

describe('sanitizeHtml', () => {
  // -- Falsy input --
  it('returns empty string for falsy input', () => {
    expect(sanitizeHtml('')).toBe('')
    expect(sanitizeHtml(null as any)).toBe('')
    expect(sanitizeHtml(undefined as any)).toBe('')
  })

  // -- Safe tags preserved --
  it('preserves safe inline tags', () => {
    const html = '<p>Hello <strong>bold</strong> <em>italic</em> <u>underline</u></p>'
    const result = sanitizeHtml(html)
    expect(result).toContain('<strong>')
    expect(result).toContain('<em>')
    expect(result).toContain('<u>')
  })

  it('preserves links with href', () => {
    const html = '<a href="https://example.com">link</a>'
    expect(sanitizeHtml(html)).toContain('href="https://example.com"')
  })

  it('preserves images with src and alt', () => {
    const result = sanitizeHtml('<img src="https://example.com/img.png" alt="photo">')
    expect(result).toContain('src="https://example.com/img.png"')
    expect(result).toContain('alt="photo"')
  })

  it('preserves headings', () => {
    for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
      expect(sanitizeHtml(`<${tag}>Title</${tag}>`)).toContain(`<${tag}>`)
    }
  })

  it('preserves lists and tables', () => {
    expect(sanitizeHtml('<ul><li>item</li></ul>')).toContain('<li>')
    expect(sanitizeHtml('<ol><li>item</li></ol>')).toContain('<ol>')
    expect(sanitizeHtml('<table><tr><td>cell</td></tr></table>')).toContain('<td>')
  })

  it('preserves code blocks', () => {
    expect(sanitizeHtml('<pre><code>x = 1</code></pre>')).toContain('<code>')
    expect(sanitizeHtml('<blockquote>quote</blockquote>')).toContain('<blockquote>')
  })

  // -- XSS: script injection --
  it('strips <script> tags', () => {
    const result = sanitizeHtml('<p>Hello</p><script>alert("xss")</script>')
    expect(result).not.toContain('<script')
    expect(result).not.toContain('alert')
  })

  it('strips script with variations', () => {
    // Uppercase
    expect(sanitizeHtml('<SCRIPT>alert(1)</SCRIPT>')).not.toContain('alert')
    // Mixed case
    expect(sanitizeHtml('<ScRiPt>alert(1)</ScRiPt>')).not.toContain('alert')
    // Extra whitespace
    expect(sanitizeHtml('<script >alert(1)</script>')).not.toContain('alert')
  })

  // -- XSS: event handlers --
  it('strips all common event handler attributes', () => {
    const handlers = ['onerror', 'onclick', 'onload', 'onmouseover', 'onfocus', 'onblur']
    for (const handler of handlers) {
      const html = `<div ${handler}="alert(1)">text</div>`
      expect(sanitizeHtml(html)).not.toContain(handler)
    }
  })

  // -- XSS: dangerous protocols --
  it('strips javascript: protocol in href', () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).not.toContain('javascript:')
  })

  it('strips javascript: with entity encoding', () => {
    // &#106; = j
    const result = sanitizeHtml('<a href="&#106;avascript:alert(1)">click</a>')
    expect(result).not.toContain('alert')
  })

  // -- XSS: style attribute (CSS injection) --
  it('strips style attribute', () => {
    const html = '<div style="background:url(javascript:alert(1))">text</div>'
    expect(sanitizeHtml(html)).not.toContain('style')
  })

  // -- XSS: dangerous tags --
  it('strips <iframe> tags', () => {
    expect(sanitizeHtml('<iframe src="https://evil.com"></iframe>')).not.toContain('<iframe')
  })

  it('strips <style> tags', () => {
    expect(sanitizeHtml('<style>body{display:none}</style><p>text</p>')).not.toContain('<style')
  })

  it('strips <form> tags', () => {
    expect(sanitizeHtml('<form action="https://evil.com">x</form>')).not.toContain('<form')
  })

  it('strips <button> tags', () => {
    expect(sanitizeHtml('<button>click</button>')).not.toContain('<button')
  })

  // -- XSS: nested/compound attacks --
  it('handles nested XSS in image tag', () => {
    const result = sanitizeHtml('<img src=x onerror="alert(1)">')
    expect(result).not.toContain('onerror')
  })

  it('strips SVG-based XSS (svg not in ALLOWED_TAGS)', () => {
    const result = sanitizeHtml('<svg onload="alert(1)"><circle r="10"/></svg>')
    expect(result).not.toContain('onload')
    expect(result).not.toContain('<svg')
  })

  it('strips data: URI XSS via iframe (real attack vector)', () => {
    // data: in iframe is the real XSS vector — iframe itself must be stripped
    const result = sanitizeHtml('<iframe src="data:text/html,<script>alert(1)</script>"></iframe>')
    expect(result).not.toContain('<iframe')
  })

  // -- Safe protocols --
  it('allows mailto: and tel: protocols', () => {
    expect(sanitizeHtml('<a href="mailto:test@example.com">email</a>')).toContain('mailto:')
    expect(sanitizeHtml('<a href="tel:+1234567890">call</a>')).toContain('tel:')
  })

  it('allows https: protocol', () => {
    expect(sanitizeHtml('<a href="https://safe.com">link</a>')).toContain('https://safe.com')
  })
})

describe('createSafeHtml', () => {
  it('returns object with __html key', () => {
    expect(createSafeHtml('<p>Hello</p>')).toEqual({ __html: '<p>Hello</p>' })
  })

  it('sanitizes before wrapping', () => {
    expect(createSafeHtml('<script>alert(1)</script>').__html).not.toContain('<script')
  })
})

describe('sanitizeCustomHtml', () => {
  it('returns empty string for falsy input', () => {
    expect(sanitizeCustomHtml('')).toBe('')
  })

  // -- Custom allows style (unlike sanitizeHtml) --
  it('allows style attribute', () => {
    expect(sanitizeCustomHtml('<div style="color: red;">styled</div>')).toContain('style=')
  })

  it('allows <style> tags for CSS-only widgets', () => {
    expect(sanitizeCustomHtml('<style>.card{color:blue}</style>')).toContain('<style>')
  })

  // -- Custom allows SVG --
  it('allows SVG elements', () => {
    const html = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'
    const result = sanitizeCustomHtml(html)
    expect(result).toContain('<svg')
    expect(result).toContain('<circle')
  })

  // -- Custom allows input/label for CSS interactivity --
  it('allows <input> and <label> for CSS-only interactivity', () => {
    const html = '<input type="radio" name="tab" id="t1" checked><label for="t1">Tab 1</label>'
    const result = sanitizeCustomHtml(html)
    expect(result).toContain('<input')
    expect(result).toContain('<label')
  })

  // -- Still strips dangerous stuff --
  it('still strips <script> tags', () => {
    expect(sanitizeCustomHtml('<script>alert(1)</script>')).not.toContain('<script')
  })

  it('still strips <iframe> tags', () => {
    expect(sanitizeCustomHtml('<iframe src="evil.com">')).not.toContain('<iframe')
  })

  it('still strips event handlers', () => {
    const handlers = ['onclick', 'onmouseover', 'onfocus', 'onblur', 'onchange', 'onsubmit']
    for (const handler of handlers) {
      expect(sanitizeCustomHtml(`<div ${handler}="alert(1)">x</div>`)).not.toContain(handler)
    }
  })

  it('still strips <form> tags', () => {
    expect(sanitizeCustomHtml('<form action="evil.com">x</form>')).not.toContain('<form')
  })
})

describe('createSafeCustomHtml', () => {
  it('returns sanitized __html with style preserved', () => {
    const result = createSafeCustomHtml('<div style="color: red;">ok</div>')
    expect(result.__html).toContain('style=')
  })
})
