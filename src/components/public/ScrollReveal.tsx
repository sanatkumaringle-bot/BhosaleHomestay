import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/** Subtle scroll reveal (2D translateY on mobile/touch for zero 3D overflow; subtle rotateX on desktop) */
export function ScrollReveal({ children, className = '', delayMs = 0 }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [allow3d, setAllow3d] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    setAllow3d(fine && window.innerWidth >= 768);
  }, []);

  useEffect(() => {
    if (revealed) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRevealed(true);
          obs.disconnect();
        }
      },
      { threshold: 0.02, rootMargin: '120px 0px 120px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [revealed]);

  const hiddenTransform = allow3d
    ? 'perspective(900px) rotateX(3deg) translateY(10px)'
    : 'translateY(8px)';
  const shownTransform = allow3d
    ? 'perspective(900px) rotateX(0deg) translateY(0px)'
    : 'translateY(0px)';

  return (
    <div
      ref={ref}
      style={{
        opacity: revealed ? 1 : 0.94,
        transform: revealed ? shownTransform : hiddenTransform,
        transition: `opacity 360ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, transform 400ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`,
      }}
      className={`min-w-0 ${className}`}
    >
      {children}
    </div>
  );
}
