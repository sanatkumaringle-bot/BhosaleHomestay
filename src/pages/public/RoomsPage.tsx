import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Car, Clock, MessageCircle, ShieldCheck, Waves, Zap } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { buildOwnerWhatsAppUrl, resolveOwnerContact } from '../../data/contact';
import { SITE_IMAGES } from '../../data/images';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { formatINR } from '../../shared/validation';
import { AmenityItem } from '../../components/public/AmenityBadge';
import { ComparePricesSection } from '../../components/public/ComparePricesSection';
import { SafeImage } from '../../components/public/SafeImage';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';
import { TiltCard } from '../../components/public/TiltCard';

type RoomFilter = 'All' | 'AC' | 'Non-AC';

export function RoomsPage() {
  const { rooms, settings, loading } = usePublicData();
  const contact = resolveOwnerContact(settings);
  const [filter, setFilter] = useState<RoomFilter>('All');

  const filteredRooms = useMemo(() => {
    if (filter === 'All') return rooms;
    return rooms.filter((r) => r.Type.toLowerCase() === filter.toLowerCase());
  }, [filter, rooms]);

  return (
    <>
      <SeoHead
        title="Rooms & Rates — Bhosale Holiday and Stay | Budget Homestay Ratnagiri"
        description="Compare AC and Non-AC private rooms at Bhosale Holiday and Stay, Ratnagiri. Transparent nightly rates for 2 adults, balcony rooms, safe, parking, and Mandavi Beach stay."
        path="/rooms"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-8">
        <header className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            Ratnagiri Coastal Stays
          </p>
          <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
            Our Rooms &amp; Rates
          </h1>
          <p className="mt-2 text-base text-ink/80">
            Room-wise rates for 2 adults, room only, non-refundable upon confirmation.
          </p>
        </header>

        {/* Glass Property-Facts Strip */}
        <div className="mt-6 rounded-[24px] glass-cream p-4 sm:p-5 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-sm text-ink/85">
          <span className="inline-flex items-center gap-2 font-medium">
            <Car className="w-4 h-4 text-palm" aria-hidden="true" />
            Parking on site
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <ShieldCheck className="w-4 h-4 text-palm" aria-hidden="true" />
            CCTV monitored
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <Zap className="w-4 h-4 text-palm" aria-hidden="true" />
            Power backup
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <Clock className="w-4 h-4 text-laterite" aria-hidden="true" />
            Check-in {settings.checkin_time || '12:00 PM'} · Check-out{' '}
            {settings.checkout_time || '10:00 AM'}
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <Waves className="w-4 h-4 text-sea" aria-hidden="true" />
            {PROPERTY_FACTS.mandaviDistanceKm} to Mandavi Beach
          </span>
        </div>

        {/* Filter Chips — single horizontal scroll row on mobile */}
        <div className="mt-7 flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
          <div className="w-full lg:w-auto overflow-x-auto no-scrollbar">
            <div className="inline-flex flex-nowrap items-center gap-2 p-1.5 rounded-full glass-cream">
              {(['All', 'AC', 'Non-AC'] as RoomFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  aria-pressed={filter === tab}
                  className={`min-h-[44px] px-5 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    filter === tab
                      ? 'bg-laterite text-white shadow-sm'
                      : 'text-kokum hover:bg-white/70'
                  }`}
                >
                  {tab === 'All' ? `All Rooms (${rooms.length})` : `${tab} Rooms`}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-ink/65">
            Estimate for 2 adults. Final confirmation by host. [CONFIRM extra-guest charges]
          </p>
        </div>

        {/* Room List */}
        {loading ? (
          <div className="mt-6 space-y-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 rounded-[24px] bg-sand/60 animate-pulse" />
            ))}
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="mt-8 rounded-[24px] bg-white p-10 text-center border border-kokum/10">
            <p className="text-kokum font-semibold">No rooms match this filter right now.</p>
            <button
              type="button"
              onClick={() => setFilter('All')}
              className="mt-3 min-h-[44px] px-4 text-sm font-semibold text-laterite underline cursor-pointer"
            >
              Show all rooms
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-6 cv-auto">
            {filteredRooms.map((room, idx) => {
              const cover = room.ImageURLs[0] || SITE_IMAGES.roomFallback.src;
              const savings = Math.max(0, room.ListedPrice - room.OfferPrice);
              return (
                <ScrollReveal key={room.RoomID} delayMs={idx * 60}>
                  <TiltCard
                    maxDeg={3}
                    className="rounded-[24px] bg-white border border-kokum/10 shadow-sm md:shadow-md overflow-hidden"
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                      {/* Photo — 4:3 on mobile, full stretch on desktop */}
                      <div className="lg:col-span-4 relative aspect-[4/3] lg:aspect-auto lg:min-h-[230px]">
                        <SafeImage
                          src={cover}
                          alt={`${room.Name} — Room ${room.RoomNumber} (illustrative placeholder photo)`}
                          width={1200}
                          height={900}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-3 left-3 rounded-full bg-kokum/85 text-white text-xs font-bold px-3 py-1">
                          Room {room.RoomNumber}
                        </span>
                        {room.RoomNumber === '105' && (
                          <span className="absolute top-3 right-3 rounded-full bg-hibiscus text-white text-xs font-bold px-3 py-1">
                            Best value
                          </span>
                        )}
                      </div>

                      {/* Details */}
                      <div className="lg:col-span-5 p-4 sm:p-6 flex flex-col justify-between">
                        <div>
                          <div className="text-xs font-semibold text-ink/60 flex flex-wrap items-center gap-2">
                            <span>{room.Type}</span>
                            <span aria-hidden="true">·</span>
                            <span>Non-refundable</span>
                            {room.MaxGuests ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Up to {room.MaxGuests} adults</span>
                              </>
                            ) : null}
                          </div>

                          <h2 className="mt-1.5 font-display font-extrabold text-xl sm:text-2xl text-kokum">
                            <Link
                              to={`/rooms/${encodeURIComponent(room.RoomID)}`}
                              className="hover:text-laterite transition-colors"
                            >
                              {room.Name}
                            </Link>
                          </h2>

                          <p className="mt-1.5 text-sm font-medium text-ink/85">{room.Beds}</p>
                          <p className="mt-2 text-sm text-ink/75 leading-relaxed">
                            {room.Description}
                          </p>
                        </div>

                        <div className="mt-4 pt-4 border-t border-kokum/10 flex flex-wrap gap-x-4 gap-y-2">
                          {room.Amenities.map((a) => (
                            <AmenityItem key={a} amenity={a} compact />
                          ))}
                        </div>
                      </div>

                      {/* Price & CTA column */}
                      <div className="lg:col-span-3 bg-sand/45 p-4 sm:p-6 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-kokum/10">
                        <div>
                          <div className="text-xs font-semibold text-ink/60">
                            Per night (2 adults)
                          </div>
                          <div className="mt-1 flex items-baseline gap-2">
                            {room.ListedPrice > room.OfferPrice && (
                              <span className="text-sm text-ink/45 line-through tabular-nums">
                                {formatINR(room.ListedPrice)}
                              </span>
                            )}
                            <span className="font-display font-extrabold text-3xl text-laterite tabular-nums">
                              {formatINR(room.OfferPrice)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-ink/70 tabular-nums">
                            + {formatINR(room.Taxes)} taxes &amp; fees / night
                          </p>
                          {savings > 0 && (
                            <p className="mt-1 text-xs font-semibold text-palm tabular-nums">
                              Save {formatINR(savings)} / night direct
                            </p>
                          )}
                          <p className="mt-2 text-[11px] text-ink/60">
                            Room only · Non-refundable
                          </p>
                        </div>

                        <div className="mt-5 flex flex-col gap-2.5">
                          <Link
                            to={`/book?room=${encodeURIComponent(room.RoomID)}&source=Room+page`}
                            className="w-full min-h-[48px] lg:min-h-[44px] rounded-full btn-3d-primary px-4 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <span>Book this room</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </Link>
                          <Link
                            to={`/rooms/${encodeURIComponent(room.RoomID)}`}
                            className="w-full min-h-[48px] lg:min-h-[44px] rounded-full bg-white border border-kokum/15 px-4 py-2.5 text-sm font-semibold text-kokum hover:bg-cream inline-flex items-center justify-center transition-colors"
                          >
                            Photos &amp; Details
                          </Link>
                          <a
                            href={buildOwnerWhatsAppUrl(
                              contact.whatsappNumber,
                              `Hello! I have a question about ${room.Name} (${room.RoomNumber}).`,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[44px] rounded-full bg-palm/10 border border-palm/20 px-4 py-2 text-xs font-semibold text-palm hover:bg-palm hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ask on WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </TiltCard>
                </ScrollReveal>
              );
            })}
          </div>
        )}

        {/* Compare prices across booking platforms */}
        <ComparePricesSection />

        {/* Teaser to Plan Your Stay (rules live on /plan only) */}
        <div className="mt-8 rounded-[20px] bg-sand/55 border border-kokum/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-ink/80">
            Checking ID requirements, arrival greeting, or house rules?
          </span>
          <Link to="/plan" className="font-semibold text-sea hover:text-kokum inline-flex items-center gap-1">
            <span>Read Plan Your Stay</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </>
  );
}
