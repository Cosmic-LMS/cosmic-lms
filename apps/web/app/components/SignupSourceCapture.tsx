'use client'

import { useEffect } from 'react'
import { isCloudEditionEnabled } from '@/app/utils/load-cloud-component'
import { captureSignupSource } from '@/app/lib/signup-source'

/** Remembers how the visitor got here. Schools register only in Cloud. */
export function SignupSourceCapture() {
  useEffect(() => {
    if (isCloudEditionEnabled()) captureSignupSource()
  }, [])
  return null
}
