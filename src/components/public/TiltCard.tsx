import React, { useEffect, useRef, useState } from 'react';

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxDeg?: number;
}

/**
 * Subtle CSS-only 3D tilt card (up to 6 deg) with moving light glare.
 * Strictly disabled below 768px, on touch devices, and when prefers-reduced-motion is active.
 */
export function TiltCard({ children, className = '', maxDeg = 5.5 }: TiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [transform, setTransform] = useState<string | undefined>(undefined);
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  useEffect(() => {
    const check = () => {
      if (typeof window === 'undefined') return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      const wide = window.innerWidth >= 768;
      setEnabled(!reduced && fine && wide);
    };
    check();
    window.addEventListener('resize', check, { passive: true });
    return () => window.removeEventListener('resize', check);
  }, []);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * 2 * maxDeg;
    const rotX = (0.5 - py) * 2 * maxDeg;
    setTransform(`perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`);
    setGlare({ x: px * 100, y: py * 100, opacity: 0.18 });
  };

  const handleLeave = () => {
    if (!enabled) return;
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg)');
    setGlare((g) => ({ ...g, opacity: 0 }));
  };

  return (
    <div
      ref={ref}
      onMouseMove={enabled ? handleMove : undefined}
      onMouseLeave={enabled ? handleLeave : undefined}
      style={
        enabled
          ? {
              transform: transform ?? 'perspective(1000px) rotateX(0deg) rotateY(0deg)',
              transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
              transformStyle: 'preserve-3d',
            }
          : undefined
      }
      className={`relative ${enabled ? 'will-change-transform' : ''} ${className}`}
    >
      {children}
      {enabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200"
          style={{
            opacity: glare.opacity,
            background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.75), transparent 60%)`,
          }}
        />
      )}
    </div>
  );
}
