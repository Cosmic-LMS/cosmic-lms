'use client'

import { useCallback, useRef, useState } from 'react'

interface GenerateOptions {
  elementRef?: React.RefObject<HTMLDivElement | null>
  filename: string
  format?: 'pdf' | 'png'
  returnBase64?: boolean // If true, returns base64 without downloading
}

/**
 * Convert an image URL to a data URL by fetching it as a blob.
 * Falls back to API proxy if direct fetch fails due to CORS.
 */
async function imageUrlToDataUrl(url: string): Promise<string | null> {
  // Try direct fetch first
  try {
    const response = await fetch(url, { mode: 'cors' })
    if (response.ok) {
      const blob = await response.blob()
      return blobToDataUrl(blob)
    }
  } catch (err) {
    // CORS error - fall through to proxy
    console.debug('[imageUrlToDataUrl] Direct fetch failed, trying proxy:', err)
  }

  // Fallback to API proxy (public endpoint, no auth needed)
  try {
    const proxyUrl = `/api/public/image-proxy?url=${encodeURIComponent(url)}`
    const response = await fetch(proxyUrl)
    if (response.ok) {
      const blob = await response.blob()
      return blobToDataUrl(blob)
    }
  } catch (err) {
    console.error('[imageUrlToDataUrl] Proxy fetch failed:', err)
  }

  return null
}

/**
 * Encode a canvas as a JPEG data URL. Some engines silently fall back to PNG
 * when JPEG encoding fails (per spec, unsupported type returns PNG), which
 * produces ~15MB PDFs instead of ~150KB. Redraw onto a fresh opaque canvas
 * and retry; return null if JPEG still can't be produced.
 */
function canvasToJpegDataUrl(canvas: HTMLCanvasElement, quality: number): string | null {
  let dataUrl = canvas.toDataURL('image/jpeg', quality)
  if (dataUrl.startsWith('data:image/jpeg')) return dataUrl

  console.warn('[useCertificateGenerator] JPEG encoding fell back to', dataUrl.slice(0, 20), '- redrawing canvas')
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = canvas.height
  const ctx = copy.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, copy.width, copy.height)
  ctx.drawImage(canvas, 0, 0)
  dataUrl = copy.toDataURL('image/jpeg', quality)
  return dataUrl.startsWith('data:image/jpeg') ? dataUrl : null
}

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(blob)
  })
}

/**
 * Preload all images in an element and convert them to data URLs.
 * Returns a map of original URL -> data URL for successfully converted images.
 */
async function preloadImagesToDataUrls(element: HTMLElement): Promise<Map<string, string>> {
  const urlMap = new Map<string, string>()
  const images = element.querySelectorAll('img')
  const urls = new Set<string>()

  images.forEach((img) => {
    const src = img.getAttribute('src')
    if (src && (src.startsWith('http://') || src.startsWith('https://'))) {
      urls.add(src)
    }
  })

  await Promise.all(
    Array.from(urls).map(async (url) => {
      const dataUrl = await imageUrlToDataUrl(url)
      if (dataUrl) {
        urlMap.set(url, dataUrl)
      }
    })
  )

  return urlMap
}

export function useCertificateGenerator() {
  const certRef = useRef<HTMLDivElement | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generate = useCallback(async ({ elementRef, filename, format = 'pdf', returnBase64 = false }: GenerateOptions): Promise<string | null> => {
    const ref = elementRef?.current || certRef.current
    if (!ref) {
      console.error('[useCertificateGenerator] Certificate ref is not set')
      setError('Element reference is not available')
      return null
    }

    setIsGenerating(true)
    setError(null)

    try {
      // Wait for fonts to be ready
      await document.fonts.ready

      // Preload all external images as data URLs to bypass CORS issues in html2canvas
      const imageDataUrls = await preloadImagesToDataUrls(ref)

      // Dynamic import like in original
      const { default: html2canvas } = await import('html2canvas')

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Timeout')), 15000)
      )

      const canvas = await Promise.race([
        html2canvas(ref, {
          scale: 2,
          width: 842,
          height: 1191,
          backgroundColor: '#ffffff',
          useCORS: true,
          // Remove problematic stylesheets and convert images to data URLs
          onclone: (clonedDoc) => {
            // Remove external stylesheets (Tailwind) to avoid lab() color parsing errors
            const links = clonedDoc.querySelectorAll('link[rel="stylesheet"]')
            links.forEach((el) => el.remove())

            // Remove style tags that contain Tailwind lab() colors
            // but keep font-face definitions
            const styles = clonedDoc.querySelectorAll('style')
            styles.forEach((el) => {
              const content = el.textContent || ''
              // Keep style elements with font definitions
              if (!content.includes('font-face')) {
                el.remove()
              }
            })

            // Replace external image URLs with preloaded data URLs
            const images = clonedDoc.querySelectorAll('img')
            images.forEach((img) => {
              const src = img.getAttribute('src')
              if (src) {
                const baseUrl = src.split('?')[0]
                for (const [originalUrl, dataUrl] of imageDataUrls) {
                  if (originalUrl === src || originalUrl.split('?')[0] === baseUrl) {
                    img.setAttribute('src', dataUrl)
                    break
                  }
                }
              }
            })
          }
        }),
        timeoutPromise
      ])

      if (format === 'png') {
        // Download as PNG
        const dataUrl = canvas.toDataURL('image/png')
        if (!returnBase64) {
          const link = document.createElement('a')
          link.download = `${filename}.png`
          link.href = dataUrl
          link.click()
        }
        return dataUrl
      }

      // Generate PDF. Server rejects attachments over 10MB (~14M base64 chars),
      // so step quality down until the result fits.
      const { default: JsPDF } = await import('jspdf')
      const MAX_PDF_BASE64_LENGTH = 13 * 1024 * 1024

      let dataUrl: string | null = null
      let pdfBase64: string | null = null
      let pdf: InstanceType<typeof JsPDF> | null = null

      for (const quality of [0.82, 0.6, 0.45]) {
        dataUrl = canvasToJpegDataUrl(canvas, quality)
        if (!dataUrl) break

        pdf = new JsPDF({ orientation: 'portrait', unit: 'px', format: [842, 1191] })
        pdf.addImage(dataUrl, 'JPEG', 0, 0, 842, 1191)
        pdfBase64 = pdf.output('datauristring').split(',')[1] || null

        if (pdfBase64 && pdfBase64.length <= MAX_PDF_BASE64_LENGTH) break
        console.warn(`[useCertificateGenerator] PDF too large at quality ${quality}: ${pdfBase64?.length} base64 chars`)
      }

      if (!dataUrl || !pdf || !pdfBase64 || pdfBase64.length > MAX_PDF_BASE64_LENGTH) {
        throw Object.assign(new Error('Certificate PDF is too large'), { code: 'PDF_TOO_LARGE' })
      }

      if (returnBase64) {
        return pdfBase64
      }

      pdf.save(`${filename}.pdf`)
      return dataUrl
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate certificate'
      setError(errorMessage)
      console.error('[useCertificateGenerator]', err)
      // Coded errors (e.g. PDF_TOO_LARGE) are propagated so callers can show a localized message
      if (err && typeof err === 'object' && 'code' in err) {
        throw err
      }
      return null
    } finally {
      setIsGenerating(false)
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  return { certRef, generate, isGenerating, error, clearError }
}
