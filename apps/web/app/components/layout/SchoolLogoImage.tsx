'use client';

import { useState } from 'react';

interface SchoolLogoImageProps {
  src: string;
  /** Optional variant for the light theme (e.g. dark lettering). */
  lightSrc?: string | null;
  alt: string;
  className?: string;
  onError?: () => void;
}

/**
 * School logo that swaps to its light-theme variant purely in CSS,
 * so the server-rendered markup is already right and nothing flashes.
 */
export function SchoolLogoImage({ src, lightSrc, alt, className = '', onError }: SchoolLogoImageProps) {
  const [lightFailed, setLightFailed] = useState(false);

  if (!lightSrc || lightFailed) {
    return <img src={src} alt={alt} className={className} onError={onError} />;
  }

  return (
    <>
      <img src={src} alt={alt} className={`${className} [[data-theme=light]_&]:hidden`} onError={onError} />
      <img
        src={lightSrc}
        alt={alt}
        className={`${className} hidden [[data-theme=light]_&]:block`}
        onError={() => setLightFailed(true)}
      />
    </>
  );
}
