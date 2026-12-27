'use client';

import React, { useState } from 'react';

interface CoverImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  /** Rendered when there is no src or the image fails to load. */
  fallback: React.ReactNode;
}

/**
 * <img> that swaps itself for a placeholder when the file is missing or broken.
 *
 * Course covers live in object storage, and a storage outage (Beget wiped its S3
 * in Nov 2026) used to leave broken-image icons all over the dashboard. Rendering
 * the same placeholder as for "no cover set" keeps the layout intact either way.
 */
export const CoverImage: React.FC<CoverImageProps> = ({ src, alt, className, fallback }) => {
  // Remember which src failed, so a new src automatically gets a fresh attempt.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || src === failedSrc) return <>{fallback}</>;

  return <img src={src} alt={alt} className={className} onError={() => setFailedSrc(src)} />;
};
