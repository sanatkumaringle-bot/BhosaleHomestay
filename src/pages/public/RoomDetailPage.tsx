import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BedDouble, Car, Clock, MessageCircle, Phone, ShieldCheck, Waves } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { buildOwnerWhatsAppUrl, resolveOwnerContact } from '../../data/contact';
import { SITE_IMAGES } from '../../data/images';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { formatINR } from '../../shared/validation';
import { AmenityItem } from '../../components/public/AmenityBadge';
import { ComparePricesSection } from '../../components/public/ComparePricesSection';
import { CoverflowCarousel } from '../../components/public/CoverflowCarousel';
import { SafeImage } from '../../components/public/SafeImage';
import { SeoHead } from '../../components/public/SeoHead';
import { useKeyboardOpen } from '../../hooks/useMobileUX';

export function RoomDetailPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { rooms, settings, loading } = usePublicData();
  const contact = resolveOwnerContact(settings);
  const keyboardOpen = useKeyboardOpen();

  const room = rooms.find(
    (r) =>
      r.RoomID.toLowerCase() === String(roomId || '').toLowerCase() ||
      r.RoomNumber === String(roomId || ''),
  );
  const otherRooms = rooms.filter((r) => r.RoomID !== room?.RoomID);
  const roomWhatsappUrl = room
    ? buildOwnerWhatsAppUrl(
        contact.whatsappNumber,
        `Hello! I have a question about ${room.Name} (${room.RoomNumber}).`,
      )
    : buildOwnerWhatsAppUrl(
        contact.whatsappNumber,
        'Hello Bhosale Holiday and Stay! I would like to ask a question.',
      );

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12">
        <div className="h-[380px] rounded-[24px] bg-sand/60 animate-pulse" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-[800px] px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-display font-bold text-kokum">Room not found</h1>
        <p className="mt-2 text-sm text-ink/75">
          We couldn’t locate that room at Bhosale Holiday and Stay.
        </p>
        <Link
          to="/rooms"
          className="mt-6 inline-flex items-center gap-2 rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Rooms
        </Link>
      </div>
    );
  }

  return (
    <>
      <SeoHead
        title={`${room.Name} (Room ${room.RoomNumber}) — Bhosale Holiday and Stay, Ratnagiri`}
        description={`${room.Name} at Bhosale Holiday and Stay, a budget homestay in Ratnagiri near Mandavi Beach. ${room.Beds}. Offer rate ${formatINR(room.OfferPrice)} + ${formatINR(room.Taxes)} taxes.`}
        path={`/rooms/${room.RoomID}`}
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-4 lg:pt-6 pb-28 lg:pb-10">
        <Link
          to="/rooms"
          className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold text-sea hover:text-kokum mb-3"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>All Rooms</span>
        </Link>

        {/* Swipeable Snap Gallery (mobile) / 3D Coverflow Gallery (desktop) */}
        <CoverflowCarousel images={room.ImageURLs} roomName={room.Name} />
        <p className="mt-2 text-center text-xs text-ink/55">
          Illustrative room photos until actual property gallery photos are linked in the Sheet.
        </p>

        {/* Room Details & Sticky Rate Card */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            <div>
              <div className="text-xs font-semibold text-laterite uppercase tracking-wider">
                Room {room.RoomNumber} · {room.Type}
              </div>
              <h1 className="mt-1 text-fluid-h1 font-display font-extrabold text-kokum">
                {room.Name}
              </h1>
              <p className="mt-2 text-base text-ink/80 max-w-2xl">{room.Description}</p>
            </div>

            <div className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6">
              <h2 className="font-display font-bold text-lg text-kokum flex items-center gap-2">
                <BedDouble className="w-5 h-5 text-laterite" aria-hidden="true" />
                Beds &amp; Layout
              </h2>
              <p className="mt-2 text-sm text-ink/85">{room.Beds}</p>
              {room.MaxGuests && (
                <p className="mt-1 text-sm text-ink/70">Up to {room.MaxGuests} adults.</p>
              )}
            </div>

            <div className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6">
              <h2 className="font-display font-bold text-lg text-kokum mb-4">
                Included Amenities
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {room.Amenities.map((amenity) => (
                  <AmenityItem key={amenity} amenity={amenity} />
                ))}
              </div>
            </div>

            {/* Property Facts Strip */}
            <div className="rounded-[24px] glass-cream p-5 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-ink/85">
              <span className="inline-flex items-center gap-2">
                <Car className="w-4 h-4 text-palm" aria-hidden="true" /> Parking on site
              </span>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-palm" aria-hidden="true" /> CCTV
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock className="w-4 h-4 text-laterite" aria-hidden="true" />
                Check-in {settings.checkin_time || '12:00 PM'} · Check-out{' '}
                {settings.checkout_time || '10:00 AM'}
              </span>
              <span className="inline-flex items-center gap-2">
                <Waves className="w-4 h-4 text-sea" aria-hidden="true" />
                {PROPERTY_FACTS.mandaviDistanceKm} to Mandavi Beach
              </span>
            </div>
          </div>

          {/* Price Block */}
          <aside className="lg:col-span-4 rounded-[24px] glass-cream-strong p-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between text-xs font-semibold text-ink/65">
              <span>Nightly Rate</span>
              <span className="text-hibiscus">Non-refundable</span>
            </div>

            <div className="mt-2 flex items-baseline gap-2.5">
              {room.ListedPrice > room.OfferPrice && (
                <span className="text-base text-ink/45 line-through tabular-nums">
                  {formatINR(room.ListedPrice)}
                </span>
              )}
              <span className="font-display font-extrabold text-3xl text-laterite tabular-nums">
                {formatINR(room.OfferPrice)}
              </span>
              <span className="text-sm text-ink/70">/ night</span>
            </div>

            <p className="mt-1 text-sm text-ink/75 tabular-nums">
              + {formatINR(room.Taxes)} taxes &amp; fees per night
            </p>
            <p className="mt-3 text-xs text-ink/65 border-t border-kokum/10 pt-3">
              Room only. Estimate for 2 adults. Final confirmation by host. [CONFIRM extra-guest
              charges]
            </p>

            <Link
              to={`/book?room=${encodeURIComponent(room.RoomID)}&source=Room+page`}
              className="mt-5 w-full min-h-[48px] rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>Check Dates</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <a
              href={roomWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 w-full min-h-[48px] rounded-full bg-palm/12 border border-palm/25 hover:bg-palm hover:text-white text-palm px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>Ask on WhatsApp</span>
            </a>

            <a
              href={contact.phoneTel}
              className="mt-2 w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-kokum hover:text-laterite transition-colors tabular-nums"
            >
              <Phone className="w-3.5 h-3.5 text-laterite" aria-hidden="true" />
              <span>Call {contact.phoneDisplay}</span>
            </a>
          </aside>
        </div>

        {/* Compare prices across booking platforms */}
        <ComparePricesSection
          roomId={room.RoomID}
          roomLabel={`${room.Name} (${room.RoomNumber})`}
        />

        {/* Other Rooms Row */}
        {otherRooms.length > 0 && (
          <section className="mt-12 lg:mt-14 pt-8 border-t border-kokum/10 cv-auto">
            <h2 className="font-display font-bold text-xl text-kokum mb-5">Other Rooms</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {otherRooms.map((other) => (
                <Link
                  key={other.RoomID}
                  to={`/rooms/${encodeURIComponent(other.RoomID)}`}
                  className="group rounded-[24px] bg-white border border-kokum/10 overflow-hidden flex flex-col sm:flex-row hover:shadow-md transition-shadow"
                >
                  <div className="sm:w-44 aspect-[4/3] sm:aspect-auto sm:h-auto shrink-0">
                    <SafeImage
                      src={other.ImageURLs[0] || SITE_IMAGES.roomFallback.src}
                      alt={`${other.Name} Room ${other.RoomNumber}`}
                      width={1200}
                      height={900}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs font-semibold text-ink/60">
                        Room {other.RoomNumber} · {other.Type}
                      </div>
                      <h3 className="font-display font-bold text-kokum group-hover:text-laterite transition-colors">
                        {other.Name}
                      </h3>
                      <p className="mt-1 text-xs text-ink/70">{other.Beds}</p>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-display font-bold text-laterite tabular-nums">
                        {formatINR(other.OfferPrice)} / night
                      </span>
                      <span className="text-xs font-semibold text-sea inline-flex items-center gap-1">
                        View <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* STICKY MOBILE BOTTOM BAR (<1024px): Price + Check Dates cleanly above the bottom dock */}
      {!keyboardOpen && (
        <div
          aria-label="Quick room booking bar"
          className="lg:hidden fixed inset-x-0 bottom-[calc(5.65rem+env(safe-area-inset-bottom))] z-30 px-3 pointer-events-none"
        >
          <div className="pointer-events-auto mx-auto max-w-md rounded-2xl bg-white/95 border border-kokum/15 shadow-lg px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display font-extrabold text-lg text-laterite tabular-nums">
                  {formatINR(room.OfferPrice)}
                </span>
                <span className="text-xs text-ink/65">/ night</span>
              </div>
              <div className="text-[11px] text-ink/60 truncate tabular-nums">
                + {formatINR(room.Taxes)} taxes · Room {room.RoomNumber}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={roomWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ask about ${room.Name} on WhatsApp`}
                className="w-11 h-11 rounded-full bg-palm/12 border border-palm/25 text-palm flex items-center justify-center shrink-0"
              >
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </a>
              <Link
                to={`/book?room=${encodeURIComponent(room.RoomID)}&source=Room+page`}
                className="min-h-[44px] shrink-0 rounded-full btn-3d-primary px-5 py-2 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <span>Check Dates</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
