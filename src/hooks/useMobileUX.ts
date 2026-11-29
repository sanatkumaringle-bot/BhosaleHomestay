import { useEffect, useState, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isEditableElement(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range'].includes(type);
  }
  return el.isContentEditable;
}

/**
 * Detects when an on-screen mobile keyboard is likely active (< 1024px):
 * - visualViewport shrink > 120px OR focused editable field on mobile/tablet.
 * - Also scrolls focused form inputs smoothly into the visible center area.
 */
export function useKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let inputFocused = false;
    let viewportShrunk = false;
    let focusBlurTimer: number | null = null;
    let scrollTimer: number | null = null;

    const sync = () => {
      const isCompact = window.innerWidth < 1024;
      setKeyboardOpen(isCompact && (inputFocused || viewportShrunk));
    };

    const onFocusIn = (e: FocusEvent) => {
      if (focusBlurTimer !== null) {
        window.clearTimeout(focusBlurTimer);
        focusBlurTimer = null;
      }
      if (isEditableElement(e.target)) {
        inputFocused = true;
        sync();
        if (window.innerWidth < 1024) {
          const target = e.target;
          if (scrollTimer !== null) window.clearTimeout(scrollTimer);
          scrollTimer = window.setTimeout(() => {
            try {
              const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              target.scrollIntoView({
                block: 'center',
                behavior: reduced ? 'auto' : 'smooth',
              });
            } catch {
              // ignore unsupported scrollIntoView options
            }
          }, 180);
        }
      }
    };

    const onFocusOut = () => {
      focusBlurTimer = window.setTimeout(() => {
        inputFocused = isEditableElement(document.activeElement);
        sync();
      }, 120);
    };

    const onViewportResize = () => {
      const vv = window.visualViewport;
      if (vv) {
        viewportShrunk = window.innerHeight - vv.height > 120;
      } else {
        viewportShrunk = false;
      }
      sync();
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', onViewportResize, { passive: true });
    window.visualViewport?.addEventListener('resize', onViewportResize);

    return () => {
      if (focusBlurTimer !== null) window.clearTimeout(focusBlurTimer);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', onViewportResize);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
    };
  }, []);

  return keyboardOpen;
}

/** Locks document scrolling while an overlay/drawer/sheet is open. */
export function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [active]);
}

/** Traps keyboard focus inside a dialog/drawer, handles Escape, and restores focus on close. */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  returnFocusRef?: RefObject<HTMLElement | null>,
  onClose?: () => void,
) {
  useEffect(() => {
    if (!active) return;

    const previouslyFocused = (returnFocusRef?.current ??
      document.activeElement) as HTMLElement | null;

    const focusFirst = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        container.focus({ preventScroll: true });
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const container = containerRef.current;
      if (!container) return;
      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFirst);
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        window.requestAnimationFrame(() => {
          previouslyFocused.focus({ preventScroll: true });
        });
      }
    };
  }, [active, containerRef, onClose, returnFocusRef]);
}

/** Tracks whether an element is currently visible in the viewport (used to pause off-screen animations). */
export function useInView(ref: RefObject<HTMLElement | null>, rootMargin = '80px'): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin, threshold: 0.01 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, rootMargin]);

  return inView;
}
