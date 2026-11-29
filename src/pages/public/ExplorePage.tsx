import React, { useMemo, useState } from 'react';
import { Clock, Compass, MapPin } from 'lucide-react';
import { EXPLORE_PLACES, type ExploreCategory } from '../../data/siteFacts';
import { SafeImage } from '../../components/public/SafeImage';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';
import { TiltCard } from '../../components/public/TiltCard';

type FilterTab = 'All' | ExploreCategory;

export function ExplorePage() {
  const [filter, setFilter] = useState<FilterTab>('All');

  const places = useMemo(() => {
    if (filter === 'All') return EXPLORE_PLACES;
    return EXPLORE_PLACES.filter((p) => p.category === filter);
  }, [filter]);

  return (
    <>
      <SeoHead
        title="Explore Ratnagiri & Mandavi Beach — Bhosale Holiday and Stay"
        description="Discover Mandavi Beach (2.7 km drive), Ratnagiri Fort, Thibaw Palace, Bhatye Beach, and Konkan orchards near Bhosale Holiday and Stay, a budget homestay in Ratnagiri."
        path="/explore"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-8">
        <header className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            Konkan Coast Guide
          </p>
          <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
            Explore Ratnagiri
          </h1>
          <p className="mt-2 text-base text-ink/80">
            Start with Mandavi Beach just a 2.7 km drive away, plus coastal forts, temples, and
            orchards.
          </p>
        </header>

        {/* Filter Chips — single horizontal scroll row on mobile */}
        <div className="mt-6 -mx-4 px-4 lg:mx-0 lg:px-0 overflow-x-auto no-scrollbar">
          <div className="inline-flex flex-nowrap lg:flex-wrap gap-2">
            {(['All', 'Beaches', 'Forts', 'Temples', 'Orchards'] as FilterTab[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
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

        {/* Tilt Cards (tilt disabled < 768px) */}
        <div className="mt-7 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6 cv-auto">
          {places.map((place, idx) => (
            <ScrollReveal key={place.id} delayMs={idx * 50}>
              <TiltCard className="h-full rounded-[24px] bg-white border border-kokum/10 overflow-hidden shadow-sm md:shadow-md flex flex-col">
                <div className="relative h-48 overflow-hidden">
                  <SafeImage
                    src={place.image}
                    alt={place.imageAlt}
                    width={1200}
                    height={800}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-kokum/80 text-white text-xs font-semibold px-3 py-1">
                    {place.category}
                  </span>
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col">
                  <h2 className="font-display font-bold text-lg text-kokum">{place.name}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-ink/70">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-laterite" aria-hidden="true" />
                      {place.distance}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-sea" aria-hidden="true" />
                      {place.travelTime}
                    </span>
                  </div>
                  <p className="mt-3 text-sm text-ink/80 leading-relaxed flex-1">
                    <span className="font-semibold text-palm">Host tip: </span>
                    {place.tip}
                  </p>
                </div>
              </TiltCard>
            </ScrollReveal>
          ))}
        </div>

        {/* Free OpenStreetMap Embed centered on Ratnagiri / Mandavi Beach (no paid API key) */}
        <section className="mt-10 lg:mt-12 rounded-[24px] bg-white border border-kokum/10 p-4 sm:p-6 shadow-sm cv-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display font-bold text-xl text-kokum flex items-center gap-2">
              <Compass className="w-5 h-5 text-sea" aria-hidden="true" />
              Ratnagiri &amp; Mandavi Beach Area Map
            </h2>
            <a
              href="https://www.openstreetmap.org/?mlat=16.9902&mlon=73.3120#map=13/16.9902/73.3120"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center text-xs font-semibold text-sea hover:underline"
            >
              Open larger map
            </a>
          </div>
          <div className="rounded-2xl overflow-hidden border border-kokum/10 h-[240px] sm:h-[380px] bg-sand/40">
            <iframe
              title="Ratnagiri and Mandavi Beach area map"
              src="https://www.openstreetmap.org/export/embed.html?bbox=73.2650%2C16.9600%2C73.3600%2C17.0250&layer=mapnik&marker=16.9902%2C73.2980"
              className="w-full h-full border-0"
              loading="lazy"
            />
          </div>
          <p className="mt-2.5 text-xs text-ink/60">
            Area pin shown near Mandavi Beach &amp; Ratnagiri town. Exact property pin shared upon
            confirmation [CONFIRM Google Maps link].
          </p>
        </section>
      </div>
    </>
  );
}
