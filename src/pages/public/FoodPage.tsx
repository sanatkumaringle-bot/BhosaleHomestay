import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bike, Star, Utensils } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { NEARBY_EATERIES, PROPERTY_FACTS } from '../../data/siteFacts';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';

export function FoodPage() {
  const { settings } = usePublicData();

  return (
    <>
      <SeoHead
        title="Food & Dining — Bhosale Holiday and Stay | Homestay in Ratnagiri"
        description="Outside food welcome and food delivery available at Bhosale Holiday and Stay, a budget homestay in Ratnagiri near Mandavi Beach. Food rated 4.5 by guests."
        path="/food"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-8">
        <header className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-kokum mb-2">
            <Star className="w-4 h-4 fill-mango text-mango" aria-hidden="true" />
            <span>Rated {PROPERTY_FACTS.foodRating} by guests</span>
            <span className="text-xs font-normal text-ink/60">[CONFIRM rating source]</span>
          </div>
          <h1 className="text-fluid-h1 font-display font-extrabold text-kokum">
            Food &amp; Dining Freedom
          </h1>
          <p className="mt-2 text-base text-ink/80">
            Bring local Konkan dishes or order doorstep delivery at your own pace. [CONFIRM whether
            in-house meals are served.]
          </p>
        </header>

        {/* Two Glass Cards */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <ScrollReveal>
            <div className="h-full rounded-[24px] glass-cream p-6 sm:p-7">
              <div className="w-12 h-12 rounded-2xl bg-palm/15 text-palm flex items-center justify-center mb-4">
                <Utensils className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display font-bold text-xl text-kokum">Outside food welcome</h2>
              <p className="mt-2 text-sm text-ink/80 leading-relaxed">
                Pick up fresh Malvani seafood, vegetarian thalis, or snacks in Ratnagiri and enjoy
                them comfortably in your room.
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={80}>
            <div className="h-full rounded-[24px] glass-cream p-6 sm:p-7">
              <div className="w-12 h-12 rounded-2xl bg-laterite/12 text-laterite flex items-center justify-center mb-4">
                <Bike className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display font-bold text-xl text-kokum">
                Food delivery available
              </h2>
              <p className="mt-2 text-sm text-ink/80 leading-relaxed">
                Local restaurants and delivery apps deliver to the homestay. Ask host Susmej for
                favourite Ratnagiri dining suggestions.
              </p>
            </div>
          </ScrollReveal>
        </div>

        {/* Optional Menu Section — shown ONLY when Settings show_menu is TRUE */}
        {settings.show_menu && (
          <section className="mt-10 rounded-[24px] bg-white border border-kokum/10 p-6 sm:p-8">
            <h2 className="font-display font-bold text-xl text-kokum">In-House Menu</h2>
            <p className="mt-2 text-sm text-ink/80">
              Ask host Susmej in advance for today’s home-style Konkan meal availability and timings.
              [CONFIRM menu items &amp; pricing]
            </p>
          </section>
        )}

        {/* Nearby Eateries List [CONFIRM] */}
        <section className="mt-10 cv-auto">
          <h2 className="font-display font-bold text-2xl text-kokum mb-4">
            Nearby Eateries &amp; Parcels
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {NEARBY_EATERIES.map((spot) => (
              <div
                key={spot.name}
                className="rounded-[24px] bg-white border border-kokum/10 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-laterite">{spot.type}</div>
                  <h3 className="mt-1 font-display font-bold text-base text-kokum">{spot.name}</h3>
                  <p className="mt-2 text-sm text-ink/75">{spot.note}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Link to Rooms / Book */}
        <div className="mt-10 rounded-[20px] bg-sand/60 border border-kokum/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-ink/80">All rooms are booked on a room-only basis.</span>
          <Link
            to="/rooms"
            className="min-h-[44px] font-semibold text-sea hover:text-kokum inline-flex items-center gap-1"
          >
            <span>See room rates</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </>
  );
}
