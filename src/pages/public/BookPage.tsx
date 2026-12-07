import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  ShieldCheck,
  Users,
} from 'lucide-react';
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
import { SITE_IMAGES } from '../../data/images';
import { useKeyboardOpen } from '../../hooks/useMobileUX';
import type { InquirySource } from '../../shared/types';
import {
  calculateNights,
  calculateStayEstimate,
  formatINR,
  getTodayIST,
  validateInquiryPayload,
} from '../../shared/validation';
import { AvailabilityCalendar } from '../../components/public/AvailabilityCalendar';
import { SafeImage } from '../../components/public/SafeImage';
import { SeoHead } from '../../components/public/SeoHead';
import { addDaysIso, DateField, SelectField } from '../../components/ui/FormFields';

const STEPS = ['Dates & Guests', 'Choose Room', 'Your Details', 'Review'] as const;
const BOOK_GUEST_OPTIONS = Array.from({ length: 10 }, (_, idx) => {
  const n = idx + 1;
  return { value: String(n), label: `${n} ${n === 1 ? 'Guest' : 'Guests'}` };
});
const ARRIVAL_OPTIONS = [
  { value: '12:00 PM - 2:00 PM', label: '12:00 PM - 2:00 PM' },
  { value: '2:00 PM - 5:00 PM', label: '2:00 PM - 5:00 PM' },
  { value: '5:00 PM - 8:00 PM', label: '5:00 PM - 8:00 PM' },
  { value: 'After 8:00 PM', label: 'After 8:00 PM' },
];

export function BookPage() {
  const { rooms, roomsLoading, settings, unavailable, refresh, setSelectedStay } = usePublicData();
  const [searchParams] = useSearchParams();
  const formLoadedAt = useRef(Date.now());
  const keyboardOpen = useKeyboardOpen();

  const initialSource = ((): InquirySource => {
    const s = searchParams.get('source');
    if (s === 'Home search bar' || s === 'Room page' || s === 'Contact page') return s;
    return 'Book page';
  })();

  const [step, setStep] = useState(0);
  const [estimateExpanded, setEstimateExpanded] = useState(false);
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || '');
  const [guests, setGuests] = useState(() => {
    const g = Number(searchParams.get('guests') || '2');
    return Number.isInteger(g) && g >= 1 && g <= 20 ? g : 2;
  });
  const [selectedRoomId, setSelectedRoomId] = useState(searchParams.get('room') || '');

  // Guest details
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [arrivalTime, setArrivalTime] = useState('12:00 PM - 2:00 PM');
  const [message, setMessage] = useState('');
  const [acceptedNonRefundable, setAcceptedNonRefundable] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedState, setConfirmedState] = useState<{
    inquiryId: string | null;
    waUrl: string;
  } | null>(null);

  const contact = resolveOwnerContact(settings);

  // Only select a room explicitly chosen by the user (or passed via ?room= query param)
  const selectedRoom = useMemo(
    () => (selectedRoomId ? rooms.find((r) => r.RoomID === selectedRoomId) || null : null),
    [rooms, selectedRoomId],
  );

  const nights = calculateNights(checkIn, checkOut);

  useEffect(() => {
    if (checkIn && checkOut && nights > 0) {
      setSelectedStay({ checkIn, checkOut, guests });
    }
  }, [checkIn, checkOut, guests, nights, setSelectedStay]);
  const estimate = selectedRoom
    ? calculateStayEstimate(selectedRoom.OfferPrice, selectedRoom.Taxes, nights)
    : { nights: 0, roomTotal: 0, taxesTotal: 0, total: 0 };

  const today = getTodayIST();

  const goNext = () => {
    setSubmitError(null);
    if (step === 0) {
      if (!checkIn || !checkOut || nights <= 0) {
        setFieldErrors({ dates: 'Please select valid check-in and check-out dates.' });
        return;
      }
      if (checkIn < today) {
        setFieldErrors({ dates: 'Check-in cannot be in the past.' });
        return;
      }
      setFieldErrors({});
      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (step === 1) {
      if (!selectedRoom) {
        setFieldErrors({ room: 'Please choose a room to continue.' });
        return;
      }
      setFieldErrors({});
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (step === 2) {
      const check = validateInquiryPayload({
        name,
        phone,
        email,
        message,
        type: 'Booking Request',
        checkIn,
        checkOut,
        guests,
      });
      const errs = { ...check.errors };
      if (!acceptedNonRefundable) {
        errs.nonRefundable = 'Please confirm that you understand this booking is non-refundable.';
      }
      setFieldErrors(errs);
      if (Object.keys(errs).length > 0) return;
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async () => {
    if (!selectedRoom) return;
    setSubmitError(null);
    setSubmitting(true);

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim();
    const combinedMessage = [
      arrivalTime ? `Est. arrival: ${arrivalTime}.` : '',
      message.trim(),
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 500);

    try {
      const saveResult = await raceWithTimeout(
        publicApi.submitInquiry({
          name: trimmedName,
          phone: trimmedPhone,
          email: trimmedEmail,
          message: combinedMessage,
          type: 'Booking Request',
          source: initialSource,
          room: selectedRoom.RoomID,
          checkIn,
          checkOut,
          guests,
          website,
          formLoadedAt: formLoadedAt.current,
        }),
        SHEET_SAVE_REDIRECT_TIMEOUT_MS,
      );

      // Preserve spam protection & server-side field validation
      if (
        saveResult.status === 'rejected' &&
        saveResult.error instanceof ApiClientError &&
        saveResult.error.status === 400
      ) {
        setSubmitError(saveResult.error.message);
        return;
      }

      const refId =
        saveResult.status === 'resolved' ? saveResult.value.data?.inquiryId || null : null;

      const waMessage = buildEnquiryWhatsAppMessage({
        kind: 'book',
        name: trimmedName,
        phone: trimmedPhone,
        checkIn,
        checkOut,
        nights,
        room: `${selectedRoom.Name} (${selectedRoom.RoomNumber})`,
        includeRoomAnyFallback: true,
        guests,
        message: combinedMessage,
        refId: refId || undefined,
      });
      const waUrl = buildOwnerWhatsAppUrl(contact.whatsappNumber, waMessage);

      setConfirmedState({ inquiryId: refId, waUrl });
      setEstimateExpanded(false);
      void refresh();
      redirectToWhatsApp(waUrl);
    } finally {
      setSubmitting(false);
    }
  };

  const fallbackWhatsappUrl = buildOwnerWhatsAppUrl(
    contact.whatsappNumber,
    buildEnquiryWhatsAppMessage({
      kind: 'book',
      name: name.trim(),
      phone: phone.trim(),
      checkIn,
      checkOut,
      nights,
      room: selectedRoom ? `${selectedRoom.Name} (${selectedRoom.RoomNumber})` : undefined,
      includeRoomAnyFallback: true,
      guests,
      message: [arrivalTime ? `Est. arrival: ${arrivalTime}.` : '', message.trim()]
        .filter(Boolean)
        .join(' '),
      refId: confirmedState?.inquiryId || undefined,
    }),
  );

  const progressPct = ((step + 1) / STEPS.length) * 100;

  return (
    <>
      <SeoHead
        title="Book Your Stay — Bhosale Holiday and Stay | Mandavi Beach Stay Ratnagiri"
        description="Check room availability and send a direct booking request to host Susmej at Bhosale Holiday and Stay, a budget homestay in Ratnagiri near Mandavi Beach."
        path="/book"
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-5 lg:pt-8 pb-28 lg:pb-12">
        <header className="max-w-2xl">
          <p className="text-xs font-bold tracking-[0.14em] text-laterite uppercase">
            Direct Host Request
          </p>
          <h1 className="mt-1.5 text-fluid-h1 font-display font-extrabold text-kokum">
            Request Your Stay
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink/80">
            Send a booking request directly to host Susmej.
          </p>
        </header>

        {/* Success Thank-You Screen */}
        {confirmedState ? (
          <div className="mt-8 max-w-2xl rounded-[24px] bg-white border border-palm/25 p-6 sm:p-9 shadow-md">
            <div className="w-14 h-14 rounded-2xl bg-palm/15 text-palm flex items-center justify-center mb-4">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="font-display font-extrabold text-2xl text-kokum">
              Booking Request Received
            </h2>
            {confirmedState.inquiryId ? (
              <p className="mt-2 text-sm text-ink/80">
                Your Inquiry ID is{' '}
                <strong className="font-mono text-laterite bg-sand/70 px-2 py-0.5 rounded">
                  {confirmedState.inquiryId}
                </strong>
                . Host Susmej will confirm availability with you.
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink/80">
                Your booking details are ready to send on WhatsApp. Host Susmej will confirm
                availability with you.
              </p>
            )}

            <div className="mt-5 rounded-2xl bg-cream p-4 text-sm space-y-1.5">
              <div>
                <span className="text-ink/65">Room: </span>
                <strong className="text-kokum">
                  {selectedRoom?.Name} (Room {selectedRoom?.RoomNumber})
                </strong>
              </div>
              <div className="tabular-nums">
                <span className="text-ink/65">Dates: </span>
                <strong className="text-kokum">
                  {checkIn} → {checkOut} ({nights} {nights === 1 ? 'night' : 'nights'})
                </strong>
              </div>
              <div className="tabular-nums">
                <span className="text-ink/65">Estimate (2 adults): </span>
                <strong className="text-laterite">{formatINR(estimate.total)}</strong>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <a
                href={confirmedState.waUrl}
                className="w-full sm:w-auto min-h-[52px] inline-flex items-center justify-center gap-2 rounded-full bg-palm hover:bg-palm/90 text-white px-7 py-3.5 text-base font-semibold shadow-sm"
              >
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
                <span>Send on WhatsApp</span>
              </a>
              <Link
                to="/"
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-sand text-kokum px-5 py-3 text-sm font-semibold hover:bg-sand/80"
              >
                Return Home
              </Link>
            </div>
            <p className="mt-3 text-xs text-ink/70">
              Tap Send in WhatsApp to deliver your request to the host.
            </p>
          </div>
        ) : (
          <>
            {/* MOBILE SLIM PROGRESS BAR (< 1024px) */}
            <div className="mt-5 lg:hidden" aria-label="Booking progress">
              <div className="flex items-center justify-between text-xs font-semibold text-kokum mb-1.5">
                <span>
                  Step {step + 1} of {STEPS.length}
                </span>
                <span className="text-laterite">{STEPS[step]}</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={step + 1}
                aria-valuemin={1}
                aria-valuemax={STEPS.length}
                className="h-2 w-full rounded-full bg-sand overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-laterite transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* DESKTOP 4-STEP PILL STEPPER (>= 1024px) */}
            <ol
              aria-label="Booking steps"
              className="hidden lg:grid mt-7 grid-cols-4 gap-2.5"
            >
              {STEPS.map((label, idx) => {
                const isDone = idx < step;
                const isCurrent = idx === step;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      disabled={idx > step}
                      onClick={() => idx < step && setStep(idx)}
                      className={`w-full min-h-[44px] rounded-2xl px-3.5 py-2.5 text-left flex items-center gap-2.5 text-sm font-semibold transition-colors ${
                        isCurrent
                          ? 'bg-kokum text-white shadow-sm'
                          : isDone
                            ? 'bg-palm/15 text-palm cursor-pointer hover:bg-palm/20'
                            : 'bg-white/70 text-ink/50 border border-kokum/10 cursor-not-allowed'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-xs flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? 'bg-mango text-ink font-bold'
                            : isDone
                              ? 'bg-palm text-white'
                              : 'bg-sand text-ink/60'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                      </span>
                      <span className="truncate">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {/* Main 2-Col Booking Workspace + Sticky Desktop Glass Price Summary */}
            <div className="mt-5 lg:mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <div className="lg:col-span-8 rounded-[24px] bg-white border border-kokum/10 p-4 sm:p-7 shadow-sm">
                {/* STEP 0: Dates & Guests */}
                {step === 0 && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display font-bold text-xl text-kokum">
                        1. Select Dates &amp; Guests
                      </h2>
                      <span className="text-xs text-ink/60">
                        Grey dates are unavailable for the selected room
                      </span>
                    </div>

                    <div className="space-y-3 sm:space-y-0 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
                      <div className="min-w-0 sm:contents">
                        <div className="date-pair-grid sm:contents">
                          <DateField
                            label="Check-in Date"
                            value={checkIn}
                            min={today}
                            surface="white"
                            onChange={(val) => {
                              setCheckIn(val);
                              if (val && (!checkOut || val >= checkOut)) {
                                setCheckOut(addDaysIso(val, 1));
                              }
                            }}
                          />
                          <DateField
                            label="Check-out Date"
                            value={checkOut}
                            min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(today, 1)}
                            surface="white"
                            onChange={setCheckOut}
                          />
                        </div>
                      </div>

                      <SelectField
                        label="Guests"
                        icon={<Users className="w-3.5 h-3.5 text-laterite shrink-0" aria-hidden="true" />}
                        value={String(Math.min(10, Math.max(1, guests)))}
                        onChange={(val) => setGuests(Number(val) || 2)}
                        options={BOOK_GUEST_OPTIONS}
                        surface="white"
                      />
                    </div>

                    {nights > 0 && (
                      <div className="flex items-center">
                        <span className="inline-flex items-center rounded-full bg-sand/85 border border-kokum/12 px-2.5 py-0.5 text-xs font-semibold text-kokum tabular-nums">
                          {nights} {nights === 1 ? 'night' : 'nights'}
                        </span>
                      </div>
                    )}

                    <AvailabilityCalendar
                      roomId={selectedRoom?.RoomID || ''}
                      unavailable={unavailable}
                      checkIn={checkIn}
                      checkOut={checkOut}
                      onChangeRange={(ci, co) => {
                        setCheckIn(ci);
                        setCheckOut(co);
                        setFieldErrors({});
                      }}
                    />

                    {fieldErrors.dates && (
                      <p role="alert" className="text-xs font-semibold text-hibiscus">
                        {fieldErrors.dates}
                      </p>
                    )}

                    <div className="sticky bottom-2 z-10 lg:static bg-white/95 lg:bg-transparent pt-2 pb-1 lg:pb-0 flex justify-end">
                      <button
                        type="button"
                        onClick={goNext}
                        className="w-full sm:w-auto min-h-[48px] rounded-full btn-3d-primary px-7 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Choose Room</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 1: Choose Room */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display font-bold text-xl text-kokum">
                        2. Choose Your Room
                      </h2>
                    </div>

                    <div className="space-y-3.5">
                      {roomsLoading && rooms.length === 0
                        ? [0, 1, 2].map((skeletonIdx) => (
                            <div
                              key={skeletonIdx}
                              aria-hidden="true"
                              className="w-full rounded-2xl border border-kokum/10 bg-cream/40 p-4 flex flex-col sm:flex-row gap-4 animate-pulse"
                            >
                              <div className="sm:w-32 h-32 sm:h-28 rounded-xl bg-sand/80 shrink-0" />
                              <div className="flex-1 space-y-2.5 py-1">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="h-5 w-48 rounded-lg bg-sand/80" />
                                  <div className="h-5 w-28 rounded-lg bg-sand/80" />
                                </div>
                                <div className="h-3.5 w-36 rounded bg-sand/70" />
                                <div className="h-3.5 w-full rounded bg-sand/60" />
                                <div className="h-3.5 w-3/4 rounded bg-sand/60" />
                              </div>
                            </div>
                          ))
                        : rooms.map((room) => {
                            const isSelected = room.RoomID === selectedRoom?.RoomID;
                            return (
                              <button
                                key={room.RoomID}
                                type="button"
                                onClick={() => {
                                  setSelectedRoomId(room.RoomID);
                                  setFieldErrors((prev) => {
                                    if (!prev.room) return prev;
                                    const next = { ...prev };
                                    delete next.room;
                                    return next;
                                  });
                                }}
                                aria-pressed={isSelected}
                                className={`w-full text-left rounded-2xl border p-4 flex flex-col sm:flex-row gap-4 transition-all cursor-pointer ${
                                  isSelected
                                    ? 'border-laterite bg-cream/70 ring-2 ring-laterite/25'
                                    : 'border-kokum/12 bg-white hover:bg-cream/40'
                                }`}
                              >
                                <div className="aspect-[4/3] sm:aspect-auto sm:w-32 sm:h-28 rounded-xl overflow-hidden shrink-0">
                                  <SafeImage
                                    src={room.ImageURLs[0] || SITE_IMAGES.roomFallback.src}
                                    alt={room.Name}
                                    width={1200}
                                    height={900}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-display font-bold text-base text-kokum">
                                      {room.Name} (Room {room.RoomNumber})
                                    </span>
                                    <span className="font-display font-extrabold text-laterite tabular-nums">
                                      {formatINR(room.OfferPrice)} + {formatINR(room.Taxes)}/night
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs text-ink/75">{room.Beds}</p>
                                  <p className="mt-1.5 text-xs text-ink/65">{room.Description}</p>
                                </div>
                              </button>
                            );
                          })}
                    </div>

                    {fieldErrors.room && (
                      <p role="alert" className="text-xs font-semibold text-hibiscus">
                        {fieldErrors.room}
                      </p>
                    )}

                    <div className="sticky bottom-2 z-10 lg:static bg-white/95 lg:bg-transparent pt-2 pb-1 lg:pb-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStep(0)}
                        className="w-full sm:w-auto min-h-[48px] lg:min-h-[44px] rounded-full bg-sand px-5 py-2 text-sm font-semibold text-kokum inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                      <button
                        type="button"
                        onClick={goNext}
                        className="w-full sm:w-auto min-h-[48px] rounded-full btn-3d-primary px-7 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Your Details</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: Guest Details */}
                {step === 2 && (
                  <div className="space-y-4">
                    <h2 className="font-display font-bold text-xl text-kokum">
                      3. Guest Details
                    </h2>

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

                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
                      <label className="block min-w-0">
                        <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                          Full Name *
                        </span>
                        <input
                          type="text"
                          required
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Primary guest (18+)"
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
                          Indian Mobile Number *
                        </span>
                        <input
                          type="tel"
                          inputMode="tel"
                          required
                          autoComplete="tel"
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
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-4">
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

                      <SelectField
                        label="Expected Arrival Time"
                        value={arrivalTime}
                        onChange={setArrivalTime}
                        options={ARRIVAL_OPTIONS}
                        surface="white"
                      />
                    </div>

                    <label className="block min-w-0">
                      <span className="block text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum mb-1.5">
                        Message or Notes (Optional, max 500 chars)
                      </span>
                      <textarea
                        rows={3}
                        maxLength={500}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Car/bike parking needs or arrival notes..."
                        className="w-full min-w-0 max-w-full rounded-[16px] lg:rounded-xl bg-white border border-kokum/15 p-3.5 text-[16px] lg:text-sm text-ink"
                      />
                    </label>

                    {/* ID Reminder */}
                    <div className="rounded-2xl bg-sand/60 border border-kokum/10 p-4 text-xs text-kokum flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-laterite shrink-0 mt-0.5" />
                      <span>
                        <strong>ID Reminder:</strong> Original Aadhaar card or Driving Licence is
                        required at check-in. Local IDs are not accepted. Primary guest must be 18+.
                      </span>
                    </div>

                    {/* Required Non-refundable Checkbox */}
                    <label className="flex items-start gap-3 cursor-pointer p-3.5 rounded-xl border border-kokum/15 bg-cream/40 min-h-[48px]">
                      <input
                        type="checkbox"
                        checked={acceptedNonRefundable}
                        onChange={(e) => setAcceptedNonRefundable(e.target.checked)}
                        className="mt-0.5 w-5 h-5 accent-laterite shrink-0"
                      />
                      <span className="text-sm text-kokum font-medium">
                        I understand this booking is non-refundable.
                      </span>
                    </label>
                    {fieldErrors.nonRefundable && (
                      <p role="alert" className="text-xs font-semibold text-hibiscus">
                        {fieldErrors.nonRefundable}
                      </p>
                    )}

                    <div className="sticky bottom-2 z-10 lg:static bg-white/95 lg:bg-transparent pt-2 pb-1 lg:pb-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="w-full sm:w-auto min-h-[48px] lg:min-h-[44px] rounded-full bg-sand px-5 py-2 text-sm font-semibold text-kokum inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back
                      </button>
                      <button
                        type="button"
                        onClick={goNext}
                        className="w-full sm:w-auto min-h-[48px] rounded-full btn-3d-primary px-7 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Review Request</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: Review & Submit */}
                {step === 3 && (
                  <div className="space-y-5">
                    <h2 className="font-display font-bold text-xl text-kokum">
                      4. Review Your Booking Request
                    </h2>

                    <div className="rounded-2xl bg-cream/75 border border-kokum/10 p-4 sm:p-5 space-y-2.5 text-sm">
                      <div className="flex justify-between gap-4">
                        <span className="text-ink/65">Guest</span>
                        <span className="font-semibold text-kokum text-right">{name}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-ink/65">Mobile</span>
                        <span className="font-semibold text-kokum tabular-nums text-right">
                          {phone}
                        </span>
                      </div>
                      {email && (
                        <div className="flex justify-between gap-4">
                          <span className="text-ink/65">Email</span>
                          <span className="font-semibold text-kokum text-right break-all">
                            {email}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between gap-4">
                        <span className="text-ink/65">Room</span>
                        <span className="font-semibold text-kokum text-right">
                          {selectedRoom?.Name} (Room {selectedRoom?.RoomNumber})
                        </span>
                      </div>
                      <div className="flex justify-between gap-4 tabular-nums">
                        <span className="text-ink/65">Dates</span>
                        <span className="font-semibold text-kokum text-right">
                          {checkIn} → {checkOut} ({nights} nights)
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-ink/65">Guests &amp; Arrival</span>
                        <span className="font-semibold text-kokum text-right">
                          {guests} · {arrivalTime}
                        </span>
                      </div>
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="rounded-2xl bg-hibiscus/10 border border-hibiscus/25 p-4 text-sm text-hibiscus flex items-start gap-2.5"
                      >
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">{submitError}</p>
                          <p className="text-xs text-ink/75 mt-1">
                            Try again or WhatsApp us directly for immediate help.
                          </p>
                          <a
                            href={fallbackWhatsappUrl}
                            className="inline-flex items-center gap-1 text-xs font-bold text-palm underline mt-1.5"
                          >
                            Message on WhatsApp
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="sticky bottom-2 z-10 lg:static bg-white/95 lg:bg-transparent pt-2 pb-1 lg:pb-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="w-full sm:w-auto min-h-[48px] lg:min-h-[44px] rounded-full bg-sand px-5 py-2 text-sm font-semibold text-kokum inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Edit Details
                      </button>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleSubmit}
                        className="w-full sm:w-auto min-h-[48px] rounded-full btn-3d-primary px-8 py-3 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                      >
                        {submitting ? 'Sending Request...' : 'Send Booking Request'}
                      </button>
                    </div>
                    <p className="text-xs text-ink/60 text-center">
                      Your details are saved and sent to the host on WhatsApp so they can reply to
                      you.
                    </p>
                  </div>
                )}
              </div>

              {/* DESKTOP Sticky Glass Price Summary (INR Indian formatting) */}
              <aside className="hidden lg:block lg:col-span-4 rounded-[24px] glass-cream-strong p-6 lg:sticky lg:top-24">
                <div className="text-xs font-bold text-laterite uppercase tracking-wider">
                  Stay Estimate (INR)
                </div>

                {selectedRoom ? (
                  <div className="mt-3">
                    <div className="font-display font-bold text-lg text-kokum">
                      {selectedRoom.Name}
                    </div>
                    <div className="text-xs text-ink/65">
                      Room {selectedRoom.RoomNumber} · {selectedRoom.Type}
                    </div>

                    <div className="mt-4 pt-4 border-t border-kokum/10 space-y-2 text-sm tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-ink/70">Dates</span>
                        <span className="font-medium text-kokum">
                          {checkIn && checkOut ? `${checkIn} → ${checkOut}` : 'Select dates'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/70">
                          Room ({formatINR(selectedRoom.OfferPrice)} × {nights || 0} nights)
                        </span>
                        <span className="font-medium text-kokum">
                          {formatINR(estimate.roomTotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-ink/70">
                          Taxes &amp; fees ({formatINR(selectedRoom.Taxes)} × {nights || 0})
                        </span>
                        <span className="font-medium text-kokum">
                          {formatINR(estimate.taxesTotal)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-kokum/15 flex items-baseline justify-between">
                      <span className="font-display font-bold text-kokum">Estimated Total</span>
                      <span className="font-display font-extrabold text-2xl text-laterite tabular-nums">
                        {formatINR(estimate.total)}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs text-ink/65 leading-snug">
                      Estimate for 2 adults. Final confirmation by host.
                    </p>
                    <p className="mt-2 text-xs text-palm font-medium">
                      No online payment taken here — host confirms first.
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-ink/75">Select a room to see your estimate</p>
                )}
              </aside>
            </div>

            {/* MOBILE COLLAPSIBLE BOTTOM SHEET ESTIMATE (< 1024px, cleanly above dock, hidden when keyboard open) */}
            {!keyboardOpen && (
              <div
                data-mobile-estimate-sheet="true"
                className="lg:hidden fixed inset-x-0 bottom-[calc(5.65rem+env(safe-area-inset-bottom))] z-30 px-3 pointer-events-none"
              >
                <div className="pointer-events-auto mx-auto max-w-md rounded-2xl bg-white/95 border border-kokum/15 shadow-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setEstimateExpanded((e) => !e)}
                    aria-expanded={estimateExpanded}
                    className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-laterite">
                        Stay Estimate (INR)
                      </div>
                      {selectedRoom ? (
                        <div className="text-sm font-display font-extrabold text-kokum tabular-nums truncate">
                          {formatINR(estimate.total)}{' '}
                          <span className="text-xs font-normal text-ink/65">
                            · Room {selectedRoom.RoomNumber}
                            {nights > 0 ? ` · ${nights}n` : ''}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-ink/70 truncate">
                          Select a room to see your estimate
                        </div>
                      )}
                    </div>
                    <span className="w-8 h-8 rounded-full bg-cream flex items-center justify-center text-kokum shrink-0">
                      {estimateExpanded ? (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {estimateExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-kokum/10 text-xs space-y-2 tabular-nums">
                      {selectedRoom ? (
                        <>
                          <div className="font-display font-bold text-sm text-kokum">
                            {selectedRoom.Name} (Room {selectedRoom.RoomNumber} · {selectedRoom.Type})
                          </div>
                          <div className="flex justify-between">
                            <span className="text-ink/70">Dates</span>
                            <span className="font-medium text-kokum">
                              {checkIn && checkOut ? `${checkIn} → ${checkOut}` : 'Select dates'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-ink/70">
                              Room ({formatINR(selectedRoom.OfferPrice)} × {nights || 0} nights)
                            </span>
                            <span className="font-medium text-kokum">
                              {formatINR(estimate.roomTotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-ink/70">
                              Taxes &amp; fees ({formatINR(selectedRoom.Taxes)} × {nights || 0})
                            </span>
                            <span className="font-medium text-kokum">
                              {formatINR(estimate.taxesTotal)}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-kokum/10 flex justify-between items-baseline">
                            <span className="font-bold text-kokum">Estimated Total</span>
                            <span className="font-display font-extrabold text-lg text-laterite">
                              {formatINR(estimate.total)}
                            </span>
                          </div>
                          <p className="text-[11px] text-palm font-medium">
                            No online payment taken here — host confirms first.
                          </p>
                        </>
                      ) : (
                        <p className="text-ink/75">
                          Choose your dates and room to calculate your stay estimate in INR.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
