import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SafeImage } from './SafeImage';

interface CoverflowCarouselProps {
  images: string[];
  roomName: string;
}

/**
 * Room photo gallery:
 * - Mobile (< 768px): Smooth native horizontal scroll-snap swipe gallery with dot indicators (no heavy 3D transforms).
 * - Desktop (>= 768px): 3D CSS-perspective Coverflow Carousel with keyboard & button controls.
 */
export function CoverflowCarousel({ images, roomName }: CoverflowCarouselProps) {
  const safeImages =
    images.length > 0
      ? images
      : ['/src/assets/images/room_economic_nonac_1795887976796.jpg'];
  const [active, setActive] = useState(0);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const prev = () => setActive((i) => (i - 1 + safeImages.length) % safeImages.length);
  const next = () => setActive((i) => (i + 1) % safeImages.length);

  const scrollToSlide = (idx: number) => {
    setActive(idx);
    const track = mobileTrackRef.current;
    if (track) {
      track.scrollTo({ left: idx * track.clientWidth, behavior: 'smooth' });
    }
  };

  const handleMobileScroll = () => {
    const track = mobileTrackRef.current;
    if (!track || track.clientWidth === 0) return;
    const idx = Math.round(track.scrollLeft / track.clientWidth);
    if (idx !== active && idx >= 0 && idx < safeImages.length) {
      setActive(idx);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (delta > 40) prev();
    else if (delta < -40) next();
    touchStartX.current = null;
  };

  return (
    <div
      className="relative select-none"
      role="region"
      aria-roledescription="carousel"
      aria-label={`${roomName} photo gallery`}
    >
      {/* MOBILE SWIPEABLE SNAP GALLERY (< 768px) */}
      <div className="md:hidden relative">
        <div
          ref={mobileTrackRef}
          onScroll={handleMobileScroll}
          className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar rounded-[20px] bg-sand/50"
        >
          {safeImages.map((src, idx) => (
            <div
              key={`${src}-${idx}`}
              className="w-full shrink-0 snap-center aspect-[4/3] overflow-hidden"
            >
              <SafeImage
                src={src}
                alt={`${roomName} view ${idx + 1} (illustrative photo until property upload)`}
                width={1200}
                height={900}
                className="w-full h-full object-cover"
                priority={idx === 0}
              />
            </div>
          ))}
        </div>
        {safeImages.length > 1 && (
          <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 text-white text-xs font-semibold px-2.5 py-1 tabular-nums">
            {active + 1} / {safeImages.length}
          </span>
        )}
      </div>

      {/* DESKTOP 3D COVERFLOW (>= 768px) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="hidden md:flex relative h-[380px] lg:h-[420px] items-center justify-center overflow-hidden rounded-[24px] bg-sand/50"
        style={{ perspective: '1100px' }}
      >
        {safeImages.map((src, idx) => {
          let offset = idx - active;
          if (safeImages.length > 2) {
            if (offset > safeImages.length / 2) offset -= safeImages.length;
            if (offset < -safeImages.length / 2) offset += safeImages.length;
          }
          const isCenter = offset === 0;
          const isHidden = Math.abs(offset) > 1;
          const translateX = offset * 56;
          const rotateY = offset * -24;
          const scale = isCenter ? 1 : 0.82;
          const zIndex = isCenter ? 20 : 10 - Math.abs(offset);

          return (
            <button
              key={`${src}-${idx}`}
              type="button"
              onClick={() => setActive(idx)}
              aria-label={`View photo ${idx + 1} of ${safeImages.length} for ${roomName}`}
              style={{
                transform: `translateX(${translateX}%) scale(${scale}) rotateY(${rotateY}deg)`,
                zIndex,
                opacity: isHidden ? 0 : isCenter ? 1 : 0.65,
                transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1), opacity 300ms ease',
              }}
              className="absolute w-[70%] h-[88%] rounded-[20px] overflow-hidden shadow-xl border border-white/60 focus-visible:ring-2 focus-visible:ring-sea cursor-pointer"
            >
              <SafeImage
                src={src}
                alt={`${roomName} view ${idx + 1} (illustrative photo until property upload)`}
                width={1200}
                height={900}
                className="w-full h-full object-cover"
                priority={idx === 0}
              />
            </button>
          );
        })}

        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous room photo"
              className="absolute left-3 z-30 w-11 h-11 rounded-full glass-cream-strong flex items-center justify-center text-kokum hover:bg-white transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next room photo"
              className="absolute right-3 z-30 w-11 h-11 rounded-full glass-cream-strong flex items-center justify-center text-kokum hover:bg-white transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {safeImages.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          {safeImages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-label={`Go to photo ${idx + 1}`}
              aria-current={idx === active ? 'true' : undefined}
              className="min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer"
            >
              <span
                className={`block h-2 rounded-full transition-all ${
                  idx === active ? 'w-7 bg-laterite' : 'w-2 bg-kokum/25 hover:bg-kokum/45'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
