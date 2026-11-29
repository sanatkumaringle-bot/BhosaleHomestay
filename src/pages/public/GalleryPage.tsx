import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { GALLERY_ITEMS, type GalleryCategory } from '../../data/gallery';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { useScrollLock } from '../../hooks/useMobileUX';
import { SafeImage } from '../../components/public/SafeImage';
import { SeoHead } from '../../components/public/SeoHead';

type Filter = 'All' | GalleryCategory;

function getTouchDistance(t1: React.Touch, t2: React.Touch) {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export function GalleryPage() {
  const [filter, setFilter] = useState<Filter>('All');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const items = useMemo(() => {
    if (filter === 'All') return GALLERY_ITEMS;
    return GALLERY_ITEMS.filter((item) => item.category === filter);
  }, [filter]);

  useScrollLock(lightboxIdx !== null);

  // Reset zoom whenever photo changes or closes
  useEffect(() => {
    setZoomScale(1);
  }, [lightboxIdx]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') setLightboxIdx((i) => (i === null ? 0 : (i + 1) % items.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) => (i === null ? 0 : (i - 1 + items.length) % items.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items.length, lightboxIdx]);

  const activeItem = lightboxIdx !== null ? items[lightboxIdx] : null;

  const goPrev = () =>
    setLightboxIdx((i) => (i === null ? 0 : (i - 1 + items.length) % items.length));
  const goNext = () => setLightboxIdx((i) => (i === null ? 0 : (i + 1) % items.length));

  const handleLightboxTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      swipeStartRef.current = null;
      pinchStartRef.current = {
        dist: getTouchDistance(e.touches[0], e.touches[1]),
        scale: zoomScale,
      };
      return;
    }
    if (e.touches.length === 1) {
      pinchStartRef.current = null;
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };

  const handleLightboxTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const nextDist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartRef.current.dist > 0) {
        const nextScale = Math.max(
          1,
          Math.min(3, pinchStartRef.current.scale * (nextDist / pinchStartRef.current.dist)),
        );
        setZoomScale(Number(nextScale.toFixed(2)));
      }
    }
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent) => {
    if (pinchStartRef.current && e.touches.length < 2) {
      pinchStartRef.current = null;
      if (zoomScale < 1.1) setZoomScale(1);
      return;
    }

    if (swipeStartRef.current && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
      const dy = Math.abs(e.changedTouches[0].clientY - swipeStartRef.current.y);
      swipeStartRef.current = null;

      // Only swipe between images when not zoomed in
      if (zoomScale <= 1.05 && Math.abs(dx) > 45 && Math.abs(dx) > dy) {
        if (dx > 0) goPrev();
        else goNext();
        return;
      }

      // Double-tap to toggle 2x zoom
      if (Math.abs(dx) < 12 && dy < 12) {
        const now = Date.now();
        if (now - lastTapRef.current < 300) {
          setZoomScale((s) => (s > 1.1 ? 1 : 2));
          lastTapRef.current = 0;
        } else {
          lastTapRef.current = now;
        }
      }
    }
  };

  return (
    <>
      <SeoHead
        title="Photo Gallery — Bhosale Holiday and Stay | Homestay in Ratnagiri"
        description="Browse rooms, property spaces, and Mandavi Beach surroundings at Bhosale Holiday and Stay, a coastal budget homestay in Ratnagiri."
        path="/gallery"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-10">
        <header className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            {PROPERTY_FACTS.photoCount} Property Photos
          </p>
          <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
            Photo Gallery
          </h1>
          <p className="mt-2 text-base text-ink/80">
            Preview scenes around the stay. Placeholder imagery is shown until real property photos
            are uploaded.
          </p>
        </header>

        {/* Category Filters — single horizontal scroll row on mobile */}
        <div className="mt-6 -mx-4 px-4 lg:mx-0 lg:px-0 overflow-x-auto no-scrollbar">
          <div className="inline-flex flex-nowrap lg:flex-wrap gap-2">
            {(['All', 'Rooms', 'Property', 'Surroundings'] as Filter[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setFilter(cat);
                  setLightboxIdx(null);
                }}
                aria-pressed={filter === cat}
                className={`min-h-[44px] px-5 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  filter === cat
                    ? 'bg-laterite text-white shadow-sm'
                    : 'glass-cream text-kokum hover:bg-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Grid on mobile & tablet; 3-Column Masonry with tilted Polaroids on desktop */}
        <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:block lg:columns-3 lg:gap-6 lg:space-y-6 cv-auto">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className={`group block w-full text-left lg:break-inside-avoid transition-transform lg:hover:scale-[1.015] cursor-pointer focus-visible:ring-2 focus-visible:ring-sea ${
                item.polaroid
                  ? 'bg-white p-2 pb-3 lg:p-3 lg:pb-5 rounded-[16px] lg:rounded-[18px] shadow-sm lg:shadow-lg border border-kokum/10'
                  : 'rounded-[18px] lg:rounded-[24px] overflow-hidden bg-white shadow-sm lg:shadow-md border border-kokum/10'
              }`}
            >
              <div
                className={`overflow-hidden ${
                  item.polaroid ? 'rounded-xl' : ''
                } aspect-[4/3] lg:aspect-auto`}
              >
                <SafeImage
                  src={item.src}
                  alt={item.alt}
                  width={item.width}
                  height={item.height}
                  className="w-full h-full lg:h-auto object-cover lg:group-hover:scale-[1.02] transition-transform duration-300"
                />
              </div>
              <div className={item.polaroid ? 'pt-2 px-0.5 lg:pt-3 lg:px-1' : 'p-2.5 sm:p-3.5 lg:p-4'}>
                <div className="text-[11px] font-semibold text-ink/55">{item.category}</div>
                <p
                  className={
                    item.polaroid
                      ? 'font-hand text-base sm:text-lg lg:text-xl text-kokum leading-tight mt-0.5 line-clamp-2'
                      : 'text-xs sm:text-sm font-semibold text-kokum mt-0.5 line-clamp-2'
                  }
                >
                  {item.caption}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Lightbox Modal with Touch Swipe & Pinch/Double-Tap Zoom */}
      {activeItem && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.caption}
          className="fixed inset-0 z-50 bg-ink/90 md:backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-cream rounded-[20px] sm:rounded-[24px] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
              {zoomScale > 1.05 && (
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  aria-label="Reset zoom"
                  className="min-h-[44px] px-3 rounded-full bg-ink/75 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{zoomScale.toFixed(1)}×</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close photo lightbox"
                className="w-11 h-11 rounded-full bg-ink/75 text-white flex items-center justify-center hover:bg-laterite transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              onTouchStart={handleLightboxTouchStart}
              onTouchMove={handleLightboxTouchMove}
              onTouchEnd={handleLightboxTouchEnd}
              style={{ touchAction: 'none' }}
              className="relative bg-ink/95 flex items-center justify-center h-[62dvh] sm:h-auto sm:max-h-[72dvh] overflow-hidden select-none"
            >
              <div
                style={{
                  transform: `scale(${zoomScale})`,
                  transition: pinchStartRef.current ? 'none' : 'transform 180ms ease-out',
                }}
                className="flex items-center justify-center w-full h-full"
              >
                <SafeImage
                  src={activeItem.src}
                  alt={activeItem.alt}
                  width={activeItem.width}
                  height={activeItem.height}
                  className="max-h-[62dvh] sm:max-h-[72dvh] w-auto object-contain"
                />
              </div>

              {items.length > 1 && zoomScale <= 1.05 && (
                <>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous photo"
                    className="absolute left-2.5 sm:left-3 w-11 h-11 rounded-full bg-white/85 text-kokum flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next photo"
                    className="absolute right-2.5 sm:right-3 w-11 h-11 rounded-full bg-white/85 text-kokum flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-laterite">{activeItem.category}</div>
                <p className="font-display font-bold text-sm sm:text-base text-kokum truncate">
                  {activeItem.caption}
                </p>
                <p className="lg:hidden text-[11px] text-ink/55 mt-0.5">
                  Swipe to browse · Pinch or double-tap to zoom
                </p>
              </div>
              <span className="text-xs text-ink/60 tabular-nums shrink-0">
                {lightboxIdx + 1} / {items.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
