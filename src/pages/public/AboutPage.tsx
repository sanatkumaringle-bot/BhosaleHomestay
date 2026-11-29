import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Compass,
  HeartHandshake,
  Languages,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { SITE_IMAGES } from '../../data/images';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { SafeImage } from '../../components/public/SafeImage';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';

export function AboutPage() {
  const { settings } = usePublicData();
  const aboutText =
    settings.about ||
    'Bhosale Holiday and Stay is a peaceful family-run homestay in Ratnagiri, 2.7 km from Mandavi Beach, offering private rooms and personal Konkan care. [CONFIRM]';

  return (
    <>
      <SeoHead
        title="About Host Susmej — Bhosale Holiday and Stay | Homestay in Ratnagiri"
        description="Meet Susmej, verified host of Bhosale Holiday and Stay in Ratnagiri. Hosting since 2026 in English, Hindi, and Marathi near Mandavi Beach."
        path="/about"
      />

      <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-8 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Host Card */}
          <ScrollReveal className="lg:col-span-5">
            <div className="rounded-[24px] glass-cream-strong p-6 sm:p-7">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-kokum text-mango font-display font-extrabold text-2xl flex items-center justify-center shrink-0">
                  S
                </div>
                <div>
                  <h2 className="font-display font-extrabold text-xl text-kokum">
                    Hosted by {PROPERTY_FACTS.host.name}
                  </h2>
                  <p className="text-xs font-semibold text-palm inline-flex items-center gap-1 mt-0.5">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Identity verified · Hosting since {PROPERTY_FACTS.host.hostingSince}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2.5 text-sm text-ink/85 border-t border-kokum/10 pt-4">
                <p className="flex items-center gap-2.5">
                  <Languages className="w-4 h-4 text-laterite shrink-0" aria-hidden="true" />
                  <span>Speaks {PROPERTY_FACTS.host.languages}</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-sea shrink-0" aria-hidden="true" />
                  <span>{PROPERTY_FACTS.host.replyTime}</span>
                </p>
              </div>

              <div className="mt-5 rounded-2xl overflow-hidden h-44">
                <SafeImage
                  src={SITE_IMAGES.courtyard.src}
                  alt={SITE_IMAGES.courtyard.alt}
                  width={SITE_IMAGES.courtyard.width}
                  height={SITE_IMAGES.courtyard.height}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </ScrollReveal>

          {/* Concise Story (<= 120 words) + 3 Value Icons */}
          <ScrollReveal className="lg:col-span-7" delayMs={70}>
            <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
              Our Homestay
            </p>
            <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
              About Bhosale Holiday and Stay
            </h1>
            <p className="mt-4 text-base text-ink/85 leading-relaxed max-w-xl">{aboutText}</p>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  icon: HeartHandshake,
                  title: 'Warm welcome',
                  desc: 'Personal greeting on arrival.',
                },
                {
                  icon: Sparkles,
                  title: 'Peaceful stay',
                  desc: 'Clean, airy coastal rooms.',
                },
                {
                  icon: Compass,
                  title: 'Local help',
                  desc: 'Beach and food tips anytime.',
                },
              ].map((val) => {
                const Icon = val.icon;
                return (
                  <div
                    key={val.title}
                    className="rounded-2xl bg-white border border-kokum/10 p-4"
                  >
                    <Icon className="w-5 h-5 text-laterite mb-2" aria-hidden="true" />
                    <h3 className="font-display font-bold text-sm text-kokum">{val.title}</h3>
                    <p className="mt-1 text-xs text-ink/70">{val.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <Link
                to="/rooms"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold"
              >
                <span>Explore Rooms</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-white border border-kokum/15 px-5 py-3 text-sm font-semibold text-kokum hover:bg-sand/60 transition-colors"
              >
                Contact Susmej
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </>
  );
}
