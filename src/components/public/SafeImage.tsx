import React, { useState } from 'react';
import { Home } from 'lucide-react';

interface SafeImageProps {
  src: string;
  srcSet?: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  sizes?: string;
}

/** Resilient image component with lazy loading, aspect attributes, and styled Konkan fallback */
export function SafeImage({
  src,
  srcSet,
  alt,
  width = 1200,
  height = 800,
  className = '',
  priority = false,
  sizes,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-sand via-cream to-sand/80 text-kokum/70 p-4 text-center ${className}`}
      >
        <Home className="w-8 h-8 mb-2 text-laterite/70" aria-hidden="true" />
        <span className="text-xs font-medium max-w-[20ch] leading-snug">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      srcSet={srcSet}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
