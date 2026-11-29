import React, { useEffect, useRef, useState } from 'react';
import { HERO_TYPING_PHRASES } from '../../data/siteFacts';

interface TypingHeadlineProps {
  phrases?: readonly string[];
  className?: string;
}

/**
 * Accessible typing headline:
 * - Screen readers read the first phrase statically via sr-only.
 * - Visual text types, pauses, deletes, cycles through phrases with a blinking cursor.
 * - Pauses automatically when off-screen or when prefers-reduced-motion is enabled.
 */
export function TypingHeadline({
  phrases = HERO_TYPING_PHRASES,
  className = '',
}: TypingHeadlineProps) {
  const containerRef = useRef<HTMLHeadingElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [charCount, setCharCount] = useState(phrases[0].length);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.1 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || !isVisible) return;

    const currentPhrase = phrases[phraseIdx] ?? phrases[0];
    let delay = deleting ? 36 : 62;

    if (!deleting && charCount === currentPhrase.length) {
      delay = 2200; // Pause on full sentence
    } else if (deleting && charCount === 0) {
      delay = 360; // Brief pause before typing next phrase
    }

    const timer = window.setTimeout(() => {
      if (!deleting) {
        if (charCount < currentPhrase.length) {
          setCharCount((c) => c + 1);
        } else {
          setDeleting(true);
        }
      } else {
        if (charCount > 0) {
          setCharCount((c) => c - 1);
        } else {
          setDeleting(false);
          setPhraseIdx((idx) => (idx + 1) % phrases.length);
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [charCount, deleting, isVisible, phraseIdx, phrases, reducedMotion]);

  const currentPhrase = phrases[phraseIdx] ?? phrases[0];
  const visibleText = reducedMotion ? phrases[0] : currentPhrase.slice(0, charCount);
  const longestPhrase = phrases.reduce((a, b) => (b.length > a.length ? b : a), phrases[0]);

  return (
    <h1 ref={containerRef} className={className}>
      {/* Static first phrase for screen readers */}
      <span className="sr-only">{phrases[0]}</span>
      {/* Grid-stacked ghost reserves exact height of the longest phrase -> zero layout jump */}
      <span aria-hidden="true" className="grid">
        <span className="col-start-1 row-start-1 invisible select-none pointer-events-none line-clamp-3">
          {longestPhrase}
        </span>
        <span className="col-start-1 row-start-1 line-clamp-3">
          {visibleText}
          {!reducedMotion && (
            <span className="inline-block w-[3px] h-[0.9em] bg-mango ml-1 align-middle rounded-sm animate-cursor" />
          )}
        </span>
      </span>
    </h1>
  );
}
