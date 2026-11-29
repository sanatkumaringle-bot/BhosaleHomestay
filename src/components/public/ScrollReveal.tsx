import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}

/** Subtle CSS rotateX + opacity scroll reveal (instant on prefers-reduced-motion) */
export function ScrollReveal({ children, className = '', delayMs = 0 }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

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

  return (
    <div
      ref={ref}
      style={{
        opacity: revealed ? 1 : 0.94,
        transform: revealed
          ? 'perspective(900px) rotateX(0deg) translateY(0px)'
          : 'perspective(900px) rotateX(3deg) translateY(10px)',
        transition: `opacity 380ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms, transform 440ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`,
      }}
      className={className}
    >
      {children}
    </div>
  );
}
