import DOMPurify from 'isomorphic-dompurify';

// Links saved before target/rel support (or without an explicit choice) default to opening
// in a new tab. Links that already carry a target (e.g. explicit "_self" from the editor)
// are left untouched.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('href')) {
    if (!node.hasAttribute('target')) {
      node.setAttribute('target', '_blank');
    }
    if (node.getAttribute('target') === '_blank' && !node.hasAttribute('rel')) {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  }
});

/**
 * Sanitize HTML content to prevent XSS attacks
 * Uses DOMPurify with safe defaults
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';

  return DOMPurify.sanitize(html, {
    // Allow safe HTML tags
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'a', 'img',
      'blockquote', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'div', 'span',
      'hr',
    ],
    // Allow safe attributes
    ALLOWED_ATTR: [
      'href', 'src', 'alt', 'title', 'class', 'id',
      'target', 'rel',
      'width', 'height',
    ],
    // Force all links to open in new tab with security
    ADD_ATTR: ['target', 'rel'],
    // Forbid dangerous protocols
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    // Remove scripts and dangerous content
    FORBID_TAGS: ['script', 'style', 'iframe', 'form', 'input', 'button', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onclick', 'onload', 'onmouseover', 'onfocus', 'onblur', 'style'],
  });
}

/**
 * Sanitize HTML and return safe object for dangerouslySetInnerHTML
 */
export function createSafeHtml(html: string): { __html: string } {
  return { __html: sanitizeHtml(html) };
}

/**
 * Sanitize custom HTML blocks with more permissive rules.
 * Allows style attributes and layout tags for custom CTA cards, banners, etc.
 * DOMPurify still strips dangerous CSS like expression(), url(), etc.
 */
export function sanitizeCustomHtml(html: string): string {
  if (!html) return '';

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li',
      'a', 'img',
      'blockquote', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'div', 'span',
      'hr',
      'section', 'figure', 'figcaption',
      'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon',
      // For CSS-only interactive widgets (carousels, tabs)
      'style', 'input', 'label',
    ],
    ALLOWED_ATTR: [
      'href', 'src', 'alt', 'title', 'class', 'id',
      'target', 'rel',
      'width', 'height',
      'style',
      // Form element attributes (for CSS-only interactivity)
      'type', 'name', 'value', 'checked', 'for',
      // SVG attributes
      'viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'd', 'cx', 'cy', 'r', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points',
      'xmlns',
    ],
    ADD_ATTR: ['target', 'rel'],
    // Without it a leading <style> is parsed into <head> and dropped, since
    // DOMPurify returns only the body — widgets usually start with their CSS.
    FORCE_BODY: true,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    FORBID_TAGS: ['script', 'iframe', 'form', 'button', 'object', 'embed', 'textarea', 'select'],
    FORBID_ATTR: ['onerror', 'onclick', 'onload', 'onmouseover', 'onfocus', 'onblur', 'onchange', 'onsubmit'],
  });
}

/**
 * Sanitize custom HTML and return safe object for dangerouslySetInnerHTML
 */
export function createSafeCustomHtml(html: string): { __html: string } {
  return { __html: sanitizeCustomHtml(html) };
}
