import React from 'react';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

/** Konkan tile-roof emblem + exact property name "Bhosale Holiday and Stay" */
export function BrandLogo({ variant = 'dark', compact = false }: BrandLogoProps) {
  const isLight = variant === 'light';
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0 max-w-full">
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 ${compact ? 'w-[30px] h-[30px] sm:w-[34px] sm:h-[34px]' : 'w-[34px] h-[34px]'}`}
      >
        <rect
          width="40"
          height="40"
          rx="12"
          fill={isLight ? 'rgba(255,255,255,0.14)' : '#A8432A'}
        />
        {/* Traditional Konkan sloped Mangalore-tile roof */}
        <path
          d="M8 21L20 11L32 21"
          stroke={isLight ? '#F4A300' : '#FBF3E4'}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 20V29.5H27.5V20"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Arched Konkan doorway */}
        <path
          d="M17.5 29.5V24.5C17.5 23.12 18.62 22 20 22C21.38 22 22.5 23.12 22.5 24.5V29.5"
          stroke={isLight ? '#F4A300' : '#FBF3E4'}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-display font-bold tracking-tight truncate ${
          compact
            ? 'text-[13px] min-[375px]:text-sm sm:text-base'
            : 'text-[15px] xl:text-base'
        } ${isLight ? 'text-white' : 'text-kokum'}`}
      >
        Bhosale Holiday and Stay
      </span>
    </span>
  );
}
