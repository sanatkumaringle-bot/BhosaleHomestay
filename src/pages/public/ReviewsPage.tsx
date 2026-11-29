import React, { useRef, useState } from 'react';
import { CheckCircle2, MessageSquarePlus, Star } from 'lucide-react';
import { publicApi } from '../../api/client';
import { usePublicData } from '../../context/PublicDataContext';
import { validateReviewPayload } from '../../shared/validation';
import { ScrollReveal } from '../../components/public/ScrollReveal';
import { SeoHead } from '../../components/public/SeoHead';

export function ReviewsPage() {
  const { reviews, settings, loading } = usePublicData();
  const formLoadedAt = useRef(Date.now());

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [stayMonth, setStayMonth] = useState('');
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateReviewPayload({ name, city, stayMonth, rating, text });
    setFieldErrors(check.errors);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const res = await publicApi.submitReview({
        name: name.trim(),
        city: city.trim(),
        stayMonth: stayMonth.trim(),
        rating,
        text: text.trim(),
        website,
        formLoadedAt: formLoadedAt.current,
      });
      setSubmittedId(res.data?.reviewId || 'Submitted');
      setName('');
      setCity('');
      setStayMonth('');
      setRating(5);
      setText('');
      formLoadedAt.current = Date.now();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your review right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Guest Reviews — Bhosale Holiday and Stay | Homestay in Ratnagiri"
        description="Read verified guest reviews of Bhosale Holiday and Stay in Ratnagiri near Mandavi Beach, or share your experience with host Susmej."
        path="/reviews"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-8 pb-10">
        {/* Rating Summary Header */}
        <div className="rounded-[24px] glass-cream p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
              Guest Stories
            </p>
            <h1 className="mt-1.5 text-fluid-h1 font-display font-extrabold text-kokum">
              What Guests Say
            </h1>
            <p className="mt-2 text-sm sm:text-base text-ink/80">
              Honest feedback from travellers who stayed at Bhosale Holiday and Stay in Ratnagiri.
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-kokum/10 px-6 py-4 text-center shrink-0">
            <div className="flex items-center justify-center gap-1.5">
              <Star className="w-6 h-6 fill-mango text-mango" aria-hidden="true" />
              <span className="font-display font-extrabold text-3xl text-kokum tabular-nums">
                {settings.rating || '4.2'}
              </span>
            </div>
            <div className="text-sm font-semibold text-palm mt-0.5">Very Good</div>
            <div className="text-xs text-ink/60 tabular-nums">
              {settings.rating_count || '23'} ratings [CONFIRM source]
            </div>
          </div>
        </div>

        {/* Content Split: Approved Reviews + Share Form */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Approved Reviews List */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display font-bold text-xl text-kokum">
              Approved Guest Reviews ({reviews.length})
            </h2>

            {loading ? (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <div key={i} className="h-32 rounded-[24px] bg-sand/60 animate-pulse" />
                ))}
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-[24px] bg-white border border-kokum/10 p-8 text-center">
                <p className="font-semibold text-kokum">No on-site reviews published yet.</p>
                <p className="mt-1 text-sm text-ink/70">
                  Stayed with us recently? Be the first to share your stay using the form.
                </p>
              </div>
            ) : (
              reviews.map((rev, idx) => (
                <ScrollReveal key={rev.ReviewID} delayMs={idx * 50}>
                  <article className="rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6 shadow-xs">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1" aria-label={`${rev.Rating} out of 5 stars`}>
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-4 h-4 ${
                              i < rev.Rating ? 'fill-mango text-mango' : 'text-kokum/20'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      {rev.StayMonth && (
                        <span className="text-xs text-ink/60">{rev.StayMonth}</span>
                      )}
                    </div>
                    <p className="mt-3 text-sm sm:text-base text-ink/90 leading-relaxed">
                      “{rev.Text}”
                    </p>
                    <div className="mt-3 text-xs font-semibold text-kokum">
                      {rev.Name}
                      {rev.City ? (
                        <span className="font-normal text-ink/65"> · {rev.City}</span>
                      ) : null}
                    </div>
                  </article>
                </ScrollReveal>
              ))
            )}
          </div>

          {/* Share Your Stay Form */}
          <aside className="lg:col-span-5 rounded-[24px] glass-cream-strong p-6 sm:p-7">
            <h2 className="font-display font-bold text-xl text-kokum flex items-center gap-2">
              <MessageSquarePlus className="w-5 h-5 text-laterite" aria-hidden="true" />
              Share Your Stay
            </h2>
            <p className="mt-1 text-xs text-ink/70">
              Reviews are published after quick host verification.
            </p>

            {submittedId ? (
              <div
                role="status"
                className="mt-5 rounded-2xl bg-palm/10 border border-palm/25 p-5 text-palm"
              >
                <div className="flex items-center gap-2 font-display font-bold text-base">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Thank you for your review!</span>
                </div>
                <p className="mt-2 text-sm text-ink/80">
                  Reference <span className="font-semibold tabular-nums">{submittedId}</span> saved
                  for approval. It will appear publicly once approved by host Susmej.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedId(null)}
                  className="mt-4 text-xs font-semibold text-laterite underline"
                >
                  Write another review
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                {/* Honeypot */}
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
                    Your Name *
                  </span>
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan Patil"
                    className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink"
                  />
                  {fieldErrors.name && (
                    <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                      {fieldErrors.name}
                    </span>
                  )}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3.5">
                  <label className="block min-w-0">
                    <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                      City *
                    </span>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Pune"
                      className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink"
                    />
                    {fieldErrors.city && (
                      <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                        {fieldErrors.city}
                      </span>
                    )}
                  </label>

                  <label className="block min-w-0">
                    <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                      Stay Month *
                    </span>
                    <input
                      type="text"
                      required
                      value={stayMonth}
                      onChange={(e) => setStayMonth(e.target.value)}
                      placeholder="e.g. Nov 2026"
                      className="w-full min-w-0 max-w-full min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] lg:text-sm text-ink"
                    />
                    {fieldErrors.stayMonth && (
                      <span role="alert" className="text-xs font-medium text-hibiscus mt-1 block">
                        {fieldErrors.stayMonth}
                      </span>
                    )}
                  </label>
                </div>

                <div>
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Rating *
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`Rate ${star} out of 5 stars`}
                        aria-pressed={rating === star}
                        className="w-12 h-12 lg:w-11 lg:h-11 rounded-xl bg-white border border-kokum/15 flex items-center justify-center cursor-pointer hover:border-mango"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= rating ? 'fill-mango text-mango' : 'text-kokum/25'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block min-w-0">
                  <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                    Your Experience *
                  </span>
                  <textarea
                    rows={4}
                    maxLength={500}
                    required
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="What stood out about the rooms, location, or hospitality?"
                    className="w-full min-w-0 max-w-full rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 p-3.5 text-[16px] lg:text-sm text-ink"
                  />
                  <div className="mt-1 flex justify-between gap-2 text-[11px] text-ink/55">
                    <span role="alert" className="text-hibiscus font-medium">
                      {fieldErrors.text || ''}
                    </span>
                    <span className="tabular-nums shrink-0">{text.length}/500</span>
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
                  className="w-full min-h-[48px] rounded-full btn-3d-primary px-6 py-3 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Review'}
                </button>
                <p className="text-[11px] text-ink/60 text-center">
                  We use your details only to reply to your enquiry.
                </p>
              </form>
            )}
          </aside>
        </div>
      </div>
    </>
  );
}
