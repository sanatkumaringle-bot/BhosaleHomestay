import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Train,
  UserCheck,
} from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { buildOwnerWhatsAppUrl, resolveOwnerContact } from '../../data/contact';
import { HOUSE_RULES, PLAN_FAQS, PROPERTY_FACTS } from '../../data/siteFacts';
import { SeoHead } from '../../components/public/SeoHead';

export function PlanPage() {
  const { settings } = usePublicData();
  const contact = resolveOwnerContact(settings);
  const planWhatsappUrl = buildOwnerWhatsAppUrl(
    contact.whatsappNumber,
    'Hello! I have a question from the Plan Your Stay page at Bhosale Holiday and Stay.',
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <>
      <SeoHead
        title="Plan Your Stay & House Rules — Bhosale Holiday and Stay, Ratnagiri"
        description="Check-in times, directions from Ratnagiri Railway Station, ID rules, house policies, cancellation terms, and FAQs for Bhosale Holiday and Stay."
        path="/plan"
        faqs={PLAN_FAQS}
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-10">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
              Official House Guide
            </p>
            <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
              Plan Your Stay
            </h1>
            <p className="mt-2 text-base text-ink/80">
              Clear arrival details, directions, and house guidelines for a smooth Ratnagiri visit.
            </p>
          </div>
          <Link
            to="/book"
            className="w-full md:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold whitespace-nowrap"
          >
            <span>Request Dates</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </header>

        {/* Top 3 Info Cards: Check-in/out, Directions, Cancellation */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Arrival & Departure */}
          <div className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6 shadow-xs">
            <h2 className="font-display font-bold text-base text-kokum flex items-center gap-2">
              <Clock className="w-5 h-5 text-laterite" aria-hidden="true" />
              Arrival &amp; Departure
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-cream p-3.5">
                <div className="text-[11px] font-semibold text-ink/60">CHECK-IN</div>
                <div className="font-display font-extrabold text-lg text-laterite mt-0.5 tabular-nums">
                  {settings.checkin_time || '12:00 PM'}
                </div>
              </div>
              <div className="rounded-2xl bg-cream p-3.5">
                <div className="text-[11px] font-semibold text-ink/60">CHECK-OUT</div>
                <div className="font-display font-extrabold text-lg text-kokum mt-0.5 tabular-nums">
                  {settings.checkout_time || '10:00 AM'}
                </div>
              </div>
            </div>
            <p className="mt-3.5 text-xs text-ink/75 flex items-start gap-2">
              <UserCheck className="w-4 h-4 text-palm shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Host {PROPERTY_FACTS.host.name} greets guests in person and assists with check-in
                (no self check-in).
              </span>
            </p>
          </div>

          {/* Directions & Proximity */}
          <div className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6 shadow-xs">
            <h2 className="font-display font-bold text-base text-kokum flex items-center gap-2">
              <Train className="w-5 h-5 text-sea" aria-hidden="true" />
              Directions &amp; Access
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-ink/85">
              <li className="flex items-center justify-between bg-cream rounded-xl px-3.5 py-2">
                <span>Ratnagiri Railway Stn</span>
                <span className="font-bold text-kokum tabular-nums">
                  {PROPERTY_FACTS.stationDistanceKm}
                </span>
              </li>
              <li className="flex items-center justify-between bg-cream rounded-xl px-3.5 py-2">
                <span>Mandavi Beach</span>
                <span className="font-bold text-palm tabular-nums">
                  {PROPERTY_FACTS.mandaviDistanceKm}
                </span>
              </li>
            </ul>
            <p className="mt-3 text-xs text-ink/70 leading-relaxed">
              Reachable via NH-66 from Mumbai (~6–7 hrs), Pune (~6 hrs), and Goa (~4.5 hrs).
              [CONFIRM travel notes &amp; exact Google Maps pin]
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link
                to="/contact"
                className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-sea hover:underline"
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> View map &amp; contact
              </Link>
              <a
                href={contact.phoneTel}
                className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-kokum hover:text-laterite tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-laterite" aria-hidden="true" />
                <span>{contact.phoneDisplay}</span>
              </a>
              <a
                href={planWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-1 text-xs font-semibold text-palm hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Cancellation Policy from Settings */}
          <div className="rounded-[24px] bg-sand/70 border border-laterite/20 p-5 sm:p-6 shadow-xs">
            <h2 className="font-display font-bold text-base text-kokum flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-hibiscus" aria-hidden="true" />
              Cancellation Policy
            </h2>
            <p className="mt-3 text-sm font-medium text-kokum leading-relaxed">
              {settings.cancellation_policy ||
                'Bookings are non-refundable and cannot be cancelled free of charge.'}
            </p>
            <p className="mt-3 text-xs text-ink/70">
              Please double-check your travel dates before confirming with the host.
            </p>
          </div>
        </div>

        {/* House Rules & Policies (ONLY place on the site for rules) */}
        <section className="mt-10 lg:mt-12 cv-auto">
          <h2 className="text-fluid-h2 font-display font-extrabold text-kokum">
            House Rules &amp; ID Policy
          </h2>
          <p className="mt-1.5 text-sm text-ink/75 max-w-xl">
            Simple guidelines to keep the homestay welcoming and peaceful for every guest.
          </p>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {HOUSE_RULES.map((group) => (
              <div
                key={group.title}
                className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6"
              >
                <h3 className="font-display font-bold text-base text-kokum flex items-center gap-2">
                  {group.tone === 'caution' && (
                    <AlertTriangle className="w-4 h-4 text-hibiscus shrink-0" aria-hidden="true" />
                  )}
                  <span>{group.title}</span>
                </h3>
                <ul className="mt-3 space-y-2 text-sm text-ink/80">
                  {group.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          group.tone === 'caution'
                            ? 'bg-hibiscus'
                            : group.tone === 'positive'
                              ? 'bg-palm'
                              : 'bg-laterite'
                        }`}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Accordion (max 8, non-repeating, 48px+ header height) */}
        <section className="mt-10 lg:mt-12 max-w-3xl cv-auto">
          <h2 className="text-fluid-h2 font-display font-extrabold text-kokum">
            Frequently Asked Questions
          </h2>

          <div className="mt-5 space-y-3">
            {PLAN_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl bg-white border border-kokum/10 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[54px] px-4 sm:px-5 py-4 text-left flex items-center justify-between gap-4 font-display font-semibold text-sm sm:text-base text-kokum hover:bg-cream/60 cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-5 h-5 text-laterite shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-4 text-sm text-ink/80 leading-relaxed border-t border-kokum/8 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
