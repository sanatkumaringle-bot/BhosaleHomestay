import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, MessageCircle, Star } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { buildOwnerWhatsAppUrl, resolveOwnerContact } from '../../data/contact';
import { FALLBACK_ROOMS } from '../../shared/fallbackRooms';
import {
  buildPlatformBookingUrl,
  findBestPlatformTotal,
  formatCheckedDate,
  formatPlatformRating,
  getPlatformTotalNightly,
  hasFreshPlatformPrice,
  isTripAdvisorPlatform,
  sortPlatforms,
  type PlatformSortMode,
} from '../../shared/platforms';
import { formatINR, getTodayIST } from '../../shared/validation';

const SORT_CHIPS: { mode: PlatformSortMode; label: string }[] = [
  { mode: 'popular', label: 'Most popular' },
  { mode: 'lowest', label: 'Lowest price' },
  { mode: 'rated', label: 'Top rated' },
];

interface ComparePricesSectionProps {
  /** Optional room ID when rendered inside a room detail page (pre-fills /book link if clicked). */
  roomId?: string;
  /** Optional room label for WhatsApp greeting on room detail page. */
  roomLabel?: string;
}

export function ComparePricesSection({ roomId, roomLabel }: ComparePricesSectionProps) {
  const { rooms, platforms, settings, selectedStay } = usePublicData();
  const [sortMode, setSortMode] = useState<PlatformSortMode>('popular');

  const contact = resolveOwnerContact(settings);
  const todayIso = getTodayIST();

  // Cheapest room's current rate from Rooms data (OfferPrice + Taxes per night)
  const cheapestRoom = useMemo(() => {
    const source = rooms.length > 0 ? rooms : FALLBACK_ROOMS;
    return source.reduce((best, r) =>
      r.OfferPrice + r.Taxes < best.OfferPrice + best.Taxes ? r : best,
    );
  }, [rooms]);

  const sortedPlatforms = useMemo(
    () => sortPlatforms(platforms, sortMode, todayIso),
    [platforms, sortMode, todayIso],
  );

  const bestPlatformTotal = useMemo(
    () => findBestPlatformTotal(platforms, todayIso),
    [platforms, todayIso],
  );

  // Direct /book link carrying chosen dates/guests (and room when on RoomDetailPage)
  const directBookTo = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedStay?.checkIn && selectedStay?.checkOut) {
      params.set('checkIn', selectedStay.checkIn);
      params.set('checkOut', selectedStay.checkOut);
      params.set('guests', String(selectedStay.guests));
    }
    if (roomId) {
      params.set('room', roomId);
      params.set('source', 'Room page');
    }
    const qs = params.toString();
    return qs ? `/book?${qs}` : '/book';
  }, [selectedStay, roomId]);

  const directWhatsappUrl = buildOwnerWhatsAppUrl(
    contact.whatsappNumber,
    roomLabel
      ? `Hello! I have a question about ${roomLabel}.`
      : 'Hello Bhosale Holiday and Stay! I would like to book a stay directly.',
  );

  return (
    <section
      aria-labelledby="compare-prices-heading"
      data-compare-prices="true"
      className="mt-12 lg:mt-14 pt-8 border-t border-kokum/10 min-w-0 max-w-full"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            Where Else We Are Listed
          </p>
          <h2
            id="compare-prices-heading"
            className="mt-1 font-display font-extrabold text-2xl sm:text-3xl text-kokum"
          >
            Compare prices
          </h2>
        </div>

        {/* Sort Chips */}
        <div className="w-full md:w-auto overflow-x-auto no-scrollbar">
          <div
            role="group"
            aria-label="Sort booking platforms"
            className="inline-flex flex-nowrap items-center gap-1.5 p-1.5 rounded-full glass-cream"
          >
            {SORT_CHIPS.map((chip) => {
              const active = sortMode === chip.mode;
              return (
                <button
                  key={chip.mode}
                  type="button"
                  onClick={() => setSortMode(chip.mode)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'bg-laterite text-white shadow-sm' : 'text-kokum hover:bg-white/70'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results List */}
      <div className="mt-5 space-y-3.5">
        {/* Pinned "Book direct with host" Card — always first regardless of sort */}
        <article
          data-compare-card="direct"
          className="rounded-[24px] glass-cream-strong border border-laterite/35 p-4 sm:p-5 md:p-6 shadow-sm"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-extrabold text-lg sm:text-xl text-kokum">
                  Book direct with host
                </h3>
                <span className="inline-flex items-center rounded-full bg-laterite text-white text-[11px] font-bold px-2.5 py-0.5 uppercase tracking-wide">
                  Direct
                </span>
              </div>
              <p className="text-xs sm:text-sm text-ink/75">
                Bhosale Holiday and Stay · Direct host confirmation with no platform commission
              </p>
            </div>

            <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5 shrink-0">
              <div className="md:text-right">
                <div className="font-display font-extrabold text-xl sm:text-2xl text-laterite tabular-nums">
                  from {formatINR(cheapestRoom.OfferPrice)}{' '}
                  <span className="text-xs sm:text-sm font-semibold text-ink/75">per night</span>
                </div>
                <div className="text-xs text-ink/70 tabular-nums">
                  + {formatINR(cheapestRoom.Taxes)} taxes and fees
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
                <Link
                  to={directBookTo}
                  className="w-full sm:w-auto min-h-[48px] md:min-h-[44px] rounded-full btn-3d-primary px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span>Send Booking Request</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <a
                  href={directWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-[48px] md:min-h-[44px] rounded-full bg-palm hover:bg-palm/90 text-white px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </article>

        {/* Platform Cards */}
        {sortedPlatforms.map((row) => {
          const tripAdvisor = isTripAdvisorPlatform(row.Platform);
          const showPrice = hasFreshPlatformPrice(row, todayIso);
          const rowTotal = getPlatformTotalNightly(row, todayIso);
          const isMostPopular = row.Rank === 1;
          const isBestPrice =
            showPrice &&
            bestPlatformTotal !== null &&
            rowTotal !== null &&
            rowTotal === bestPlatformTotal;
          const ratingChip = formatPlatformRating(row.Rating, row.Reviews);
          const checkedLabel = showPrice ? formatCheckedDate(row.PriceUpdated) : '';
          const outboundUrl = buildPlatformBookingUrl(row.Platform, row.URL, selectedStay);

          const buttonLabel = tripAdvisor
            ? 'Read reviews'
            : showPrice
              ? `Book on ${row.Platform}`
              : 'Check latest price';

          return (
            <article
              key={row.Platform}
              data-compare-card="platform"
              data-platform-name={row.Platform}
              className="rounded-[22px] bg-white border border-kokum/10 p-4 sm:p-5 shadow-xs hover:shadow-sm transition-shadow"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Left: Platform name, badges, optional rating chip */}
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold text-lg text-kokum tracking-tight">
                      {row.Platform}
                    </h3>
                    {isMostPopular && (
                      <span className="inline-flex items-center rounded-full bg-sand text-kokum border border-kokum/12 text-[11px] font-bold px-2.5 py-0.5">
                        Most popular
                      </span>
                    )}
                    {isBestPrice && (
                      <span className="inline-flex items-center rounded-full bg-palm/12 text-palm border border-palm/25 text-[11px] font-bold px-2.5 py-0.5">
                        Best price
                      </span>
                    )}
                  </div>

                  {ratingChip && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-cream border border-kokum/10 px-2.5 py-1 text-xs font-semibold text-kokum tabular-nums">
                      <Star
                        className="w-3.5 h-3.5 text-mango fill-mango shrink-0"
                        aria-hidden="true"
                      />
                      <span>{ratingChip}</span>
                    </div>
                  )}
                </div>

                {/* Right: Price (when fresh & non-TripAdvisor) + Outbound Button */}
                <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-5 shrink-0">
                  {showPrice && row.Price !== null && (
                    <div className="md:text-right">
                      <div className="font-display font-extrabold text-xl text-kokum tabular-nums">
                        from {formatINR(row.Price)}{' '}
                        <span className="text-xs font-semibold text-ink/70">per night</span>
                      </div>
                      {row.Taxes !== null && row.Taxes > 0 && (
                        <div className="text-xs text-ink/70 tabular-nums">
                          + {formatINR(row.Taxes)} taxes and fees
                        </div>
                      )}
                      {checkedLabel && (
                        <div className="mt-0.5 text-[11px] text-ink/55 tabular-nums">
                          Checked {checkedLabel}
                        </div>
                      )}
                    </div>
                  )}

                  <a
                    href={outboundUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow sponsored"
                    className="w-full md:w-auto md:min-w-[188px] min-h-[48px] md:min-h-[44px] rounded-full bg-cream hover:bg-sand/85 border border-kokum/15 px-5 py-2.5 text-sm font-semibold text-kokum inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>{buttonLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-ink/60 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Honest pricing note */}
      <p className="mt-4 text-xs text-ink/65">
        Prices are checked by the host and may change. The final price is shown on the booking site.
      </p>
    </section>
  );
}
