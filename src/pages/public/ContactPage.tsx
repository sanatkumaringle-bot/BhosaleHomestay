import React, { useRef, useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { ApiClientError, publicApi } from '../../api/client';
import { usePublicData } from '../../context/PublicDataContext';
import {
  buildEnquiryWhatsAppMessage,
  buildOwnerWhatsAppUrl,
  raceWithTimeout,
  redirectToWhatsApp,
  resolveOwnerContact,
  SHEET_SAVE_REDIRECT_TIMEOUT_MS,
} from '../../data/contact';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { validateInquiryPayload } from '../../shared/validation';
import { SeoHead } from '../../components/public/SeoHead';

export function ContactPage() {
  const { settings } = usePublicData();
  const formLoadedAt = useRef(Date.now());

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentState, setSentState] = useState<{ inquiryId: string | null; waUrl: string } | null>(
    null,
  );

  const contact = resolveOwnerContact(settings);
  const whatsappUrl = buildOwnerWhatsAppUrl(
    contact.whatsappNumber,
    'Hello! I have a question from the Contact page of Bhosale Holiday and Stay.',
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    const check = validateInquiryPayload({
      name: trimmedName,
      phone: trimmedPhone,
      email: trimmedEmail,
      message: trimmedMessage,
      type: 'Enquiry',
    });
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const saveResult = await raceWithTimeout(
        publicApi.submitInquiry({
          name: trimmedName,
          phone: trimmedPhone,
          email: trimmedEmail,
          message: trimmedMessage,
          type: 'Enquiry',
          source: 'Contact page',
          website,
          formLoadedAt: formLoadedAt.current,
        }),
        SHEET_SAVE_REDIRECT_TIMEOUT_MS,
      );

      // Keep anti-spam & server-side field validation intact
      if (
        saveResult.status === 'rejected' &&
        saveResult.error instanceof ApiClientError &&
        saveResult.error.status === 400
      ) {
        if (saveResult.error.fieldErrors) {
          setFieldErrors(saveResult.error.fieldErrors);
        }
        setError(saveResult.error.message);
        return;
      }

      const refId =
        saveResult.status === 'resolved' ? saveResult.value.data?.inquiryId || null : null;

      const waMessage = buildEnquiryWhatsAppMessage({
        kind: 'question',
        name: trimmedName,
        phone: trimmedPhone,
        message: trimmedMessage,
        refId: refId || undefined,
      });
      const waUrl = buildOwnerWhatsAppUrl(contact.whatsappNumber, waMessage);

      setSentState({ inquiryId: refId, waUrl });
      setName('');
      setPhone('');
      setEmail('');
      setMessage('');
      formLoadedAt.current = Date.now();
      redirectToWhatsApp(waUrl);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Contact & Directions — Bhosale Holiday and Stay | Ratnagiri Homestay"
        description="Reach host Susmej at Bhosale Holiday and Stay in Ratnagiri via phone, WhatsApp, email, or enquiry form. 2.7 km from Mandavi Beach."
        path="/contact"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-12">
        <header className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            Direct Contact
          </p>
          <h1 className="mt-2 text-fluid-h1 font-display font-extrabold text-kokum">
            Contact Host Susmej
          </h1>
          <p className="mt-2 text-base text-ink/80 inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-palm" aria-hidden="true" />
            <span>Host {PROPERTY_FACTS.host.replyTime.toLowerCase()}.</span>
          </p>
        </header>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
          {/* Contact Details + Map */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6 space-y-4">
              {settings.address && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-laterite shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold text-ink/60">Address</div>
                    <p className="text-sm font-medium text-kokum mt-0.5">{settings.address}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-laterite shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-ink/60">Phone</div>
                  <a
                    href={contact.phoneTel}
                    className="text-sm font-semibold text-sea hover:underline tabular-nums"
                  >
                    {contact.phoneDisplay}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MessageCircle className="w-5 h-5 text-palm shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-ink/60">WhatsApp</div>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-palm hover:underline"
                  >
                    Message on WhatsApp
                  </a>
                </div>
              </div>

              {settings.email && (
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-sea shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold text-ink/60">Email</div>
                    <a
                      href={`mailto:${settings.email}`}
                      className="text-sm font-semibold text-sea hover:underline break-all"
                    >
                      {settings.email}
                    </a>
                  </div>
                </div>
              )}

              {/* Full-width quick-action buttons on mobile (Call, WhatsApp, Directions) */}
              <div className="pt-2 border-t border-kokum/10 flex flex-col sm:flex-row sm:flex-wrap gap-2.5 lg:hidden">
                <a
                  href={contact.phoneTel}
                  className="w-full sm:flex-1 min-h-[48px] rounded-full btn-3d-primary px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span>Call</span>
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 min-h-[48px] rounded-full bg-palm text-white px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href="https://www.openstreetmap.org/?mlat=16.9902&mlon=73.2980#map=14/16.9902/73.2980"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 min-h-[48px] rounded-full bg-cream border border-kokum/15 text-kokum px-5 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4 text-laterite" aria-hidden="true" />
                  <span>Directions</span>
                </a>
              </div>
            </div>

            <div className="rounded-[24px] overflow-hidden border border-kokum/10 bg-white h-[240px] lg:h-[280px] shadow-xs">
              <iframe
                title="Bhosale Holiday and Stay Ratnagiri map"
                src="https://www.openstreetmap.org/export/embed.html?bbox=73.2750%2C16.9700%2C73.3450%2C17.0150&layer=mapnik&marker=16.9902%2C73.2980"
                className="w-full h-full border-0"
                loading="lazy"
              />
            </div>
          </div>

          {/* Short Enquiry Form */}
          <div className="lg:col-span-6 rounded-[24px] glass-cream-strong p-5 sm:p-7">
            <h2 className="font-display font-bold text-xl text-kokum">Send an Enquiry</h2>
            <p className="mt-1 text-xs text-ink/70">
              Ask about group stays, directions, or local Ratnagiri tips.
            </p>

            {sentState ? (
              <div
                role="status"
                className="mt-5 rounded-2xl bg-palm/10 border border-palm/25 p-5 text-palm"
              >
                <div className="flex items-center gap-2 font-display font-bold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>
                    {sentState.inquiryId
                      ? `Enquiry Sent (${sentState.inquiryId})`
                      : 'Enquiry Ready on WhatsApp'}
                  </span>
                </div>
                <p className="mt-2 text-sm text-ink/80">
                  Thank you! Host Susmej usually replies within 6 hours.
                </p>
                <a
                  href={sentState.waUrl}
                  className="mt-4 w-full min-h-[52px] rounded-full bg-palm hover:bg-palm/90 text-white px-6 py-3 text-base font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
                >
                  <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  <span>Send on WhatsApp</span>
                </a>
                <p className="mt-2.5 text-xs text-ink/75 text-center">
                  Tap Send in WhatsApp to deliver your request to the host.
                </p>
                <button
                  type="button"
                  onClick={() => setSentState(null)}
                  className="mt-3 min-h-[44px] text-xs font-semibold text-laterite underline cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  aria-hidden="true"
                />

                <label className="block min-w-0">
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Full Name *
                  </span>
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink"
                  />
                  {fieldErrors.name && (
                    <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                      {fieldErrors.name}
                    </span>
                  )}
                </label>

                <label className="block min-w-0">
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Mobile Number *
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit Indian mobile"
                    className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink tabular-nums"
                  />
                  {fieldErrors.phone && (
                    <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                      {fieldErrors.phone}
                    </span>
                  )}
                </label>

                <label className="block min-w-0">
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Email (Optional)
                  </span>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink"
                  />
                  {fieldErrors.email && (
                    <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                      {fieldErrors.email}
                    </span>
                  )}
                </label>

                <label className="block min-w-0">
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Message
                  </span>
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can host Susmej help with your stay?"
                    className="w-full min-w-0 max-w-full rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 p-3.5 text-[16px] lg:text-sm text-ink"
                  />
                  <div className="mt-1 flex justify-between gap-2 text-[11px] text-ink/55">
                    <span role="alert" className="text-hibiscus font-medium">
                      {fieldErrors.message || ''}
                    </span>
                    <span className="tabular-nums shrink-0">{message.length}/500</span>
                  </div>
                </label>

                {error && (
                  <p role="alert" className="text-xs font-semibold text-hibiscus">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{submitting ? 'Sending...' : 'Send Enquiry'}</span>
                </button>
                <p className="text-[11px] text-ink/60 text-center">
                  Your details are saved and sent to the host on WhatsApp so they can reply to you.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
