import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  Check,
  Loader2,
  MapPin,
  ShieldCheck,
  Star,
  Users,
  Waves,
} from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { resolveOwnerContact } from '../../data/contact';
import { SITE_IMAGES } from '../../data/images';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { useInView } from '../../hooks/useMobileUX';
import { calculateNights, formatINR, getTodayIST } from '../../shared/validation';
import { SafeImage } from '../../components/public/SafeImage';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';
import { TiltCard } from '../../components/public/TiltCard';
import { TypingHeadline } from '../../components/public/TypingHeadline';
import { addDaysIso, DateField, SelectField } from '../../components/ui/FormFields';

const GUEST_OPTIONS = Array.from({ length: 10 }, (_, idx) => {
  const n = idx + 1;
  return { value: String(n), label: `${n} ${n === 1 ? 'Guest' : 'Guests'}` };
});

export function HomePage() {
  const { rooms, settings, reviews, loading, setSelectedStay } = usePublicData();
  const contact = resolveOwnerContact(settings);
  const navigate = useNavigate();
  const heroRef = useRef<HTMLElement>(null);
  const ribbonRef = useRef<HTMLDivElement>(null);
  const roomsTrackRef = useRef<HTMLDivElement>(null);
  const ribbonInView = useInView(ribbonRef);

  const today = getTodayIST();
  const [checkIn, setCheckIn] = useState(addDaysIso(today, 2));
  const [checkOut, setCheckOut] = useState(addDaysIso(today, 4));
  const [guests, setGuests] = useState(2);
  const [searching, setSearching] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [activeRoomSlide, setActiveRoomSlide] = useState(0);

  // Subtle parallax ONLY on desktop fine-pointer devices (>= 1024px); disabled on touch screens & reduced-motion
  const [parallax, setParallax] = useState({ mx: 0, my: 0, scrollY: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isDesktopParallax, setIsDesktopParallax] = useState(false);

  useEffect(() => {
    const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
    setReducedMotion(mqReduced.matches);

    const updateMode = () => {
      setIsDesktopParallax(window.innerWidth >= 1024 && mqFine.matches && !mqReduced.matches);
    };
    updateMode();

    const onScroll = () => {
      if (mqReduced.matches || window.innerWidth < 1024 || !mqFine.matches) return;
      const y = Math.min(window.scrollY, 500);
      setParallax((p) => ({ ...p, scrollY: y }));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateMode, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateMode);
    };
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reducedMotion || !isDesktopParallax || !heroRef.current) return;
    const rect = heroRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax((p) => ({ ...p, mx: nx, my: ny }));
  };

  const handleHeroMouseLeave = () => {
    if (!isDesktopParallax) return;
    setParallax((p) => ({ ...p, mx: 0, my: 0 }));
  };

  const handleCheckInChange = (val: string) => {
    setCheckIn(val);
    const nextCheckOut = val && (!checkOut || val >= checkOut) ? addDaysIso(val, 1) : checkOut;
    if (val && (!checkOut || val >= checkOut)) {
      setCheckOut(nextCheckOut);
    }
    if (val && nextCheckOut) {
      setSelectedStay({ checkIn: val, checkOut: nextCheckOut, guests });
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searching) return;
    setSearching(true);
    const safeCheckOut = checkIn && (!checkOut || checkOut <= checkIn)
      ? addDaysIso(checkIn, 1)
      : checkOut;
    if (checkIn && safeCheckOut) {
      setSelectedStay({ checkIn, checkOut: safeCheckOut, guests });
    }
    const params = new URLSearchParams();
    if (checkIn) params.set('checkIn', checkIn);
    if (safeCheckOut) params.set('checkOut', safeCheckOut);
    params.set('guests', String(guests));
    params.set('source', 'Home search bar');
    window.setTimeout(() => {
      navigate(`/book?${params.toString()}`);
    }, 120);
  };

  const handleRoomsTrackScroll = () => {
    const track = roomsTrackRef.current;
    if (!track || track.children.length === 0) return;
    const firstCard = track.children[0] as HTMLElement;
    const step = firstCard.offsetWidth + 16;
    if (step <= 0) return;
    const idx = Math.max(0, Math.min(2, Math.round(track.scrollLeft / step)));
    if (idx !== activeRoomSlide) setActiveRoomSlide(idx);
  };

  const scrollToRoomCard = (idx: number) => {
    setActiveRoomSlide(idx);
    const track = roomsTrackRef.current;
    if (!track || !track.children[idx]) return;
    const card = track.children[idx] as HTMLElement;
    track.scrollTo({ left: card.offsetLeft - 16, behavior: 'smooth' });
  };

  const featuredQuote = reviews[0] ?? null;
  const ratingValue = settings.rating || '4.2';
  const ratingCount = settings.rating_count || '23';
  const featuredRooms = rooms.slice(0, 3);
  const nights = calculateNights(checkIn, checkOut);

  const heroBgTransform =
    reducedMotion || !isDesktopParallax
      ? undefined
      : `scale(1.03) translate3d(${Math.max(-10, Math.min(10, parallax.mx * -10)).toFixed(1)}px, ${Math.max(
          -12,
          Math.min(12, parallax.my * -8 + Math.min(parallax.scrollY * 0.024, 10)),
        ).toFixed(1)}px, 0)`;

  return (
    <>
      <SeoHead
        title="Bhosale Holiday and Stay — Homestay in Ratnagiri near Mandavi Beach"
        description="Book direct at Bhosale Holiday and Stay, a peaceful budget homestay in Ratnagiri 2.7 km from Mandavi Beach. Hosted by Susmej with parking and AC & Non-AC rooms."
        path="/"
        includeLodgingSchema
      />

      {/* HERO SECTION: Stacked layout on < 1024px (bright whole photo + Kokum text below); overlay hero preserved on desktop >= 1024px */}
      <section
        ref={heroRef}
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        className="mx-auto max-w-[1280px] px-4 lg:px-6 pt-0 lg:pt-3 pb-4 lg:pb-10"
      >
        <div className="home-hero-box flex flex-col gap-5 lg:gap-0 lg:relative lg:isolate lg:rounded-[24px] lg:overflow-hidden lg:min-h-[min(80dvh,640px)] lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12 lg:shadow-xl lg:bg-gradient-to-br lg:from-kokum lg:to-laterite">
          {/* Photo Card: 4:3 on phones, 16:10 from 600px; full-bleed background inside desktop overlay hero */}
          <div className="relative w-full aspect-[4/3] min-[600px]:aspect-[16/10] rounded-[24px] overflow-hidden shadow-md bg-gradient-to-br from-kokum to-laterite lg:static lg:aspect-auto lg:rounded-none lg:overflow-visible lg:shadow-none lg:bg-none lg:contents">
            {/* Real <img> — zero blur, zero brightness filter, explicit width/height, no lazy load, no parallax on touch */}
            {!heroImgFailed && (
              <img
                src={SITE_IMAGES.hero.src}
                srcSet={SITE_IMAGES.hero.srcSet}
                sizes={SITE_IMAGES.hero.sizes}
                alt={SITE_IMAGES.hero.alt}
                width={SITE_IMAGES.hero.width}
                height={SITE_IMAGES.hero.height}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full lg:absolute lg:inset-0 z-0 object-cover object-[70%_85%] lg:object-[75%_100%]"
                style={{
                  filter: 'none',
                  transform: heroBgTransform,
                  transition: isDesktopParallax ? 'transform 220ms ease-out' : undefined,
                }}
              />
            )}

            {/* Mobile/tablet (<1024px): very light top 25% gradient ONLY so photo stays bright & natural */}
            <div
              aria-hidden="true"
              className="lg:hidden absolute top-0 inset-x-0 h-1/4 z-[1] pointer-events-none bg-gradient-to-b from-[#2A1C16]/[0.18] to-transparent"
            />

            {/* Desktop (>=1024px): existing readability scrim */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute inset-0 z-[1] pointer-events-none hero-mist-scrim"
            />

            {/* Decorative Konkan palm-leaf SVG silhouette (desktop only) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 240 240"
              fill="none"
              className="pointer-events-none hidden lg:block absolute -top-6 -right-6 z-[2] w-56 h-56 text-cream/18"
              style={{
                transform:
                  reducedMotion || !isDesktopParallax
                    ? undefined
                    : `translate3d(${Math.max(-12, Math.min(12, parallax.mx * 12)).toFixed(1)}px, ${Math.max(
                        -12,
                        Math.min(12, parallax.my * 10 - Math.min(parallax.scrollY * 0.02, 8)),
                      ).toFixed(1)}px, 0)`,
                transition: 'transform 220ms ease-out',
              }}
            >
              <path
                d="M230 10C170 40 130 90 105 165M230 10C185 18 138 35 95 75M230 10C205 60 185 118 175 185M230 10C155 62 105 125 65 215"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Badges: top-left (12px sticker) & bottom-right (12px rating pill) on <1024px; top row on desktop */}
            <div className="lg:relative lg:z-10 lg:flex lg:items-center lg:justify-between lg:gap-3">
              <span className="absolute top-3 left-3 z-10 lg:static inline-block font-hand text-[12px] leading-tight lg:text-2xl text-mango bg-kokum/90 lg:bg-kokum/85 lg:backdrop-blur-md px-2.5 py-1 lg:px-3.5 lg:py-1 rounded-xl border border-white/20 -rotate-1 lg:-rotate-2 shadow-sm lg:shadow-md">
                Konkan warmth since 2026
              </span>

              <Link
                to="/reviews"
                className="absolute bottom-3 right-3 z-10 lg:static rounded-full px-2.5 py-1 lg:px-4 lg:py-2 inline-flex items-center gap-1.5 lg:gap-2 text-white text-[12px] leading-tight lg:text-sm font-medium bg-[#2A1C16]/70 lg:bg-[#2A1C16]/55 lg:backdrop-blur-md border border-white/25 hover:bg-[#2A1C16]/80 transition-colors shadow-sm shrink-0"
              >
                <Star className="w-3.5 h-3.5 lg:w-4 lg:h-4 fill-mango text-mango shrink-0" aria-hidden="true" />
                <span className="tabular-nums font-semibold">Rated {ratingValue}</span>
                <span aria-hidden="true">·</span>
                <span>Very Good</span>
              </Link>
            </div>
          </div>

          {/* Text block: directly under photo on cream background (<1024px); overlaid center-left on desktop (>=1024px) */}
          <div className="relative z-10 min-w-0 max-w-full lg:max-w-[520px] lg:my-auto lg:pt-4 text-left">
            <TypingHeadline className="text-fluid-hero font-display font-extrabold text-kokum lg:text-white text-left lg:[text-shadow:0_2px_12px_rgba(42,28,22,0.60)]" />
            <p className="mt-2 lg:mt-4 text-[15px] leading-relaxed lg:text-lg text-ink lg:text-white font-medium max-w-md lg:[text-shadow:0_1px_10px_rgba(42,28,22,0.55)]">
              Welcome to Bhosale Holiday and Stay, Ratnagiri.
            </p>
            <p className="mt-1 lg:mt-1.5 text-[13px] lg:text-sm text-ink/75 lg:text-cream font-medium lg:[text-shadow:0_1px_8px_rgba(42,28,22,0.55)]">
              Check-in {settings.checkin_time || '12:00 PM'} · Check-out{' '}
              {settings.checkout_time || '10:00 AM'}
            </p>
          </div>

          {/* Extra bottom breathing room on desktop so lower-right house & red roof stay open */}
          <div className="hidden lg:block h-6" aria-hidden="true" />
        </div>

        {/* Search Card: 20px below text block on mobile/tablet & desktop; 1-col below 480px, 2-col 480–1023px, 4-col on desktop */}
        <form
          onSubmit={handleSearchSubmit}
          aria-label="Check stay availability"
          className="relative z-20 mt-5 mx-auto w-full max-w-full lg:max-w-[1040px] box-border overflow-hidden rounded-[24px] glass-cream-strong p-4 lg:p-5"
          style={{
            transform:
              reducedMotion || !isDesktopParallax
                ? undefined
                : `translate3d(${Math.max(-6, Math.min(6, parallax.mx * 6)).toFixed(1)}px, 0, 0)`,
            transition: isDesktopParallax ? 'transform 220ms ease-out' : undefined,
          }}
        >
          <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:gap-3 lg:items-end">
            <div className="min-w-0 lg:contents">
              <div className="date-pair-grid lg:contents">
                <DateField
                  label="Check-in"
                  value={checkIn}
                  min={today}
                  required
                  onChange={handleCheckInChange}
                />
                <DateField
                  label="Check-out"
                  value={checkOut}
                  min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(today, 1)}
                  required
                  onChange={(val) => {
                    setCheckOut(val);
                    if (checkIn && val && val > checkIn) {
                      setSelectedStay({ checkIn, checkOut: val, guests });
                    }
                  }}
                />
              </div>

              {nights > 0 && (
                <div className="mt-2 flex items-center lg:hidden">
                  <span className="inline-flex items-center rounded-full bg-sand/85 border border-kokum/12 px-2.5 py-0.5 text-xs font-semibold text-kokum tabular-nums">
                    {nights} {nights === 1 ? 'night' : 'nights'}
                  </span>
                </div>
              )}
            </div>

            <SelectField
              label="Guests"
              icon={<Users className="w-3.5 h-3.5 text-laterite shrink-0" aria-hidden="true" />}
              value={String(guests)}
              onChange={(val) => {
                const nextGuests = Number(val) || 2;
                setGuests(nextGuests);
                if (checkIn && checkOut && checkOut > checkIn) {
                  setSelectedStay({ checkIn, checkOut, guests: nextGuests });
                }
              }}
              options={GUEST_OPTIONS}
            />

            <button
              type="submit"
              disabled={searching}
              className="w-full lg:w-auto h-[52px] min-h-[52px] lg:h-[46px] lg:min-h-[46px] rounded-full btn-3d-primary px-6 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-75"
            >
              {searching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <span>Check Availability</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-[13px] lg:text-xs text-ink/65 leading-snug break-words flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span>
              Check-in {settings.checkin_time || '12:00 PM'} · Check-out{' '}
              {settings.checkout_time || '10:00 AM'}
              {nights > 0 ? (
                <span className="hidden lg:inline font-semibold text-kokum">
                  {' '}
                  · {nights} {nights === 1 ? 'night' : 'nights'}
                </span>
              ) : null}
            </span>
            <span>Direct booking request</span>
          </p>
        </form>
      </section>

      {/* TRUST STRIP (2x2 clean grid on mobile with tight spacing below search card; 4-col on desktop) */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-2 pb-8 lg:py-8 cv-auto">
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))] gap-3 sm:gap-4">
          {[
            {
              icon: Waves,
              title: 'Near the beach',
              text: `Mandavi Beach, ${PROPERTY_FACTS.mandaviDistanceKm}.`,
              accent: 'text-sea bg-sea/10',
            },
            {
              icon: Car,
              title: 'Parking on site',
              text: 'Easy for cars and bikes.',
              accent: 'text-laterite bg-laterite/10',
            },
            {
              icon: ShieldCheck,
              title: 'Verified host',
              text: `Hosted by ${PROPERTY_FACTS.host.name}.`,
              phone: true,
              accent: 'text-palm bg-palm/10',
            },
            {
              icon: Star,
              title: `Rated ${ratingValue}`,
              text: `Very Good, ${ratingCount} ratings.`,
              accent: 'text-mango bg-mango/15',
            },
          ].map((tile, idx) => {
            const Icon = tile.icon;
            return (
              <ScrollReveal key={tile.title} delayMs={idx * 60}>
                <div className="h-full rounded-[20px] sm:rounded-[24px] glass-cream p-3.5 sm:p-5 flex flex-col sm:flex-row items-start gap-2.5 sm:gap-4 md:hover:-translate-y-1 transition-transform">
                  <div
                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${tile.accent}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-kokum text-sm sm:text-base leading-snug">
                      {tile.title}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-ink/75 leading-snug">{tile.text}</p>
                    {'phone' in tile && tile.phone && (
                      <a
                        href={contact.phoneTel}
                        className="mt-1 inline-block text-xs font-semibold text-sea hover:underline tabular-nums"
                      >
                        {contact.phoneDisplay}
                      </a>
                    )}
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* SPLIT SECTION: MORE THAN A STAY (image first, text below, full-width button on mobile) */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 lg:py-12 cv-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
          <ScrollReveal className="lg:col-span-5">
            <TiltCard className="arch-mask overflow-hidden shadow-md md:shadow-xl border-4 border-white">
              <SafeImage
                src={SITE_IMAGES.courtyard.src}
                alt={SITE_IMAGES.courtyard.alt}
                width={SITE_IMAGES.courtyard.width}
                height={SITE_IMAGES.courtyard.height}
                className="w-full h-[260px] sm:h-[360px] lg:h-[380px] object-cover"
              />
            </TiltCard>
            <p className="mt-2 text-center text-xs text-ink/55">
              Illustrative Konkan courtyard photo (placeholder)
            </p>
          </ScrollReveal>

          <ScrollReveal className="lg:col-span-7" delayMs={80}>
            <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
              Why Choose Us
            </p>
            <h2 className="mt-2 text-fluid-h2 font-display font-extrabold text-kokum">
              More Than a Stay
            </h2>
            <p className="mt-3 text-base text-ink/80 max-w-xl leading-relaxed">
              Enjoy clean private rooms, quiet coastal mornings, and personal check-in care from
              host Susmej in Ratnagiri.
            </p>

            <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                'Parking available',
                'Balcony rooms',
                'Hot and cold water',
                'Power backup',
              ].map((item) => (
                <li
                  key={item}
                  className="rounded-2xl bg-white/90 border border-kokum/10 px-4 py-3 flex items-center gap-3 text-sm font-medium text-ink"
                >
                  <span className="w-6 h-6 rounded-full bg-palm/15 text-palm flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <Link
                to="/about"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold"
              >
                <span>Learn More</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/plan"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-white border border-kokum/15 px-5 py-3 text-sm font-semibold text-kokum hover:bg-sand/60 transition-colors"
              >
                House Guide &amp; Directions
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* OUR ROOMS TEASER (horizontal snap carousel ~80vw + dots on mobile; 3-col grid on md+) */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 lg:py-12 cv-auto">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6 lg:mb-7">
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
              Our Rooms
            </p>
            <h2 className="mt-1.5 text-fluid-h2 font-display font-extrabold text-kokum">
              Three Private Homestay Rooms
            </h2>
            <p className="mt-1.5 text-sm text-ink/75 max-w-lg">
              Room-wise booking for couples, solo travellers, and family groups.
            </p>
          </div>
          <Link
            to="/rooms"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-sea hover:text-kokum transition-colors"
          >
            <span>Compare all rooms &amp; rates</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[360px] rounded-[24px] bg-sand/60 animate-pulse border border-white/60"
              />
            ))}
          </div>
        ) : (
          <>
            <div
              ref={roomsTrackRef}
              onScroll={handleRoomsTrackScroll}
              className="flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-2 md:pb-0"
            >
              {featuredRooms.map((room, idx) => {
                const cover = room.ImageURLs[0] || SITE_IMAGES.roomFallback.src;
                const badge =
                  room.RoomNumber === '105'
                    ? 'Best value'
                    : room.RoomNumber === '101'
                      ? 'Popular'
                      : null;

                return (
                  <ScrollReveal
                    key={room.RoomID}
                    delayMs={idx * 70}
                    className="w-[80vw] max-w-[320px] shrink-0 snap-center md:w-auto md:max-w-none"
                  >
                    <TiltCard className="h-full rounded-[24px] bg-white border border-kokum/10 overflow-hidden shadow-sm md:shadow-md flex flex-col">
                      <div className="relative h-48 sm:h-52 overflow-hidden">
                        <SafeImage
                          src={cover}
                          alt={`${room.Name} — Room ${room.RoomNumber} (illustrative photo)`}
                          width={1200}
                          height={900}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-transparent" />
                        {badge && (
                          <span className="absolute top-3 left-3 rounded-full bg-hibiscus text-white text-xs font-bold px-3 py-1 shadow-sm">
                            {badge}
                          </span>
                        )}
                        <span className="absolute bottom-3 left-3 text-xs font-semibold text-white bg-ink/70 md:bg-ink/55 md:backdrop-blur-md px-2.5 py-1 rounded-lg">
                          Room {room.RoomNumber} · {room.Type}
                        </span>
                      </div>

                      <div className="p-4 sm:p-5 flex-1 flex flex-col">
                        <h3 className="font-display font-bold text-lg text-kokum">{room.Name}</h3>
                        <p className="mt-1 text-xs text-ink/70">{room.Beds}</p>
                        <p className="mt-2 text-sm text-ink/80 line-clamp-2">{room.Description}</p>

                        <div className="mt-auto pt-4 flex items-end justify-between gap-3 border-t border-kokum/10">
                          <div>
                            <div className="text-xs text-ink/55">From / night</div>
                            <div className="font-display font-extrabold text-xl text-laterite tabular-nums">
                              {formatINR(room.OfferPrice)}
                            </div>
                          </div>
                          <Link
                            to={`/rooms/${encodeURIComponent(room.RoomID)}`}
                            className="min-h-[44px] inline-flex items-center rounded-full bg-sand hover:bg-laterite hover:text-white text-kokum px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap"
                          >
                            View Room
                          </Link>
                        </div>
                      </div>
                    </TiltCard>
                  </ScrollReveal>
                );
              })}
            </div>

            {/* Mobile Carousel Dot Indicators */}
            {featuredRooms.length > 1 && (
              <div className="mt-3 flex md:hidden items-center justify-center gap-2">
                {featuredRooms.map((room, idx) => (
                  <button
                    key={room.RoomID}
                    type="button"
                    onClick={() => scrollToRoomCard(idx)}
                    aria-label={`View ${room.Name}`}
                    aria-current={idx === activeRoomSlide ? 'true' : undefined}
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`block h-2 rounded-full transition-all ${
                        idx === activeRoomSlide ? 'w-7 bg-laterite' : 'w-2 bg-kokum/25'
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      {/* GUEST QUOTE TEASER (only if at least one approved review exists) */}
      {featuredQuote && (
        <section className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 lg:py-8 cv-auto">
          <ScrollReveal>
            <div className="rounded-[24px] bg-sand/75 border border-kokum/10 p-5 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
              <div className="max-w-2xl">
                <div
                  className="flex items-center gap-1 text-mango mb-2"
                  aria-label={`${featuredQuote.Rating} out of 5 stars`}
                >
                  {Array.from({ length: featuredQuote.Rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-mango text-mango" aria-hidden="true" />
                  ))}
                  <span className="ml-2 text-xs font-semibold text-kokum/75">
                    Guest story · {featuredQuote.StayMonth}
                  </span>
                </div>
                <blockquote className="font-display font-bold text-lg sm:text-xl text-kokum leading-snug">
                  “{featuredQuote.Text}”
                </blockquote>
                <p className="mt-2 text-sm text-ink/70">
                  {featuredQuote.Name}
                  {featuredQuote.City ? ` · ${featuredQuote.City}` : ''}
                </p>
              </div>

              <Link
                to="/reviews"
                className="w-full md:w-auto min-h-[46px] justify-center shrink-0 inline-flex items-center gap-2 rounded-full bg-white border border-kokum/15 px-5 py-3 text-sm font-semibold text-kokum hover:bg-kokum hover:text-white transition-colors"
              >
                <span>Read more stories</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </ScrollReveal>
        </section>
      )}

      {/* FUNKY 10% SCROLLING RIBBON + KOKUM MAROON CTA BAND */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-6 pb-4 cv-auto">
        <div className="rounded-[24px] overflow-hidden bg-kokum text-white shadow-md md:shadow-xl">
          {/* Short scrolling ribbon — automatically paused when off-screen */}
          <div
            ref={ribbonRef}
            aria-hidden="true"
            className="bg-hibiscus/90 text-white py-2 overflow-hidden whitespace-nowrap border-b border-white/15"
          >
            <div
              className={`inline-flex items-center gap-8 text-xs sm:text-sm font-semibold tracking-wide animate-ribbon ${
                ribbonInView ? '' : 'animate-ribbon-paused'
              }`}
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <span key={i} className="inline-flex items-center gap-6">
                  <span>Welcome</span>
                  <span>·</span>
                  <span>Relax</span>
                  <span>·</span>
                  <span>Sunset</span>
                  <span>·</span>
                  <span>Beach days</span>
                  <span>·</span>
                </span>
              ))}
            </div>
          </div>

          <div className="p-5 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-6">
            <div className="max-w-xl">
              <p className="font-hand text-xl sm:text-2xl text-mango">Your Ratnagiri stay awaits</p>
              <h2 className="mt-1 text-fluid-h2 font-display font-extrabold text-white">
                Ready for a peaceful Konkan getaway?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-cream/85">
                Request your dates directly with host Susmej — 2.7 km from Mandavi Beach.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0">
              <Link
                to="/book"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full btn-3d-mango px-7 py-3.5 text-sm sm:text-base font-bold"
              >
                <span>Book Your Stay</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-white/12 hover:bg-white/20 text-white border border-white/25 px-5 py-3.5 text-sm font-semibold transition-colors"
              >
                <MapPin className="w-4 h-4" aria-hidden="true" />
                <span>Contact Host</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
