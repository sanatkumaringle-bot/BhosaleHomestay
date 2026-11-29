import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { UnavailableSlot } from '../../shared/types';
import { expandStayDates, getTodayIST } from '../../shared/validation';

interface AvailabilityCalendarProps {
  roomId: string;
  unavailable: UnavailableSlot[];
  checkIn: string;
  checkOut: string;
  onChangeRange: (checkIn: string, checkOut: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/**
 * Interactive availability calendar:
 * - Greys out past dates (Asia/Kolkata)
 * - Greys out dates unavailable for selected roomId or "ALL"
 * - Prevents selecting a stay range containing an unavailable night
 */
export function AvailabilityCalendar({
  roomId,
  unavailable,
  checkIn,
  checkOut,
  onChangeRange,
}: AvailabilityCalendarProps) {
  const today = useMemo(() => getTodayIST(), []);
  const [todayY, todayM] = today.split('-').map(Number);

  const initialMonth = useMemo(() => {
    if (checkIn && /^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
      const [y, m] = checkIn.split('-').map(Number);
      return { year: y, month: m - 1 };
    }
    return { year: todayY, month: todayM - 1 };
  }, [checkIn, todayM, todayY]);

  const [viewYear, setViewYear] = useState(initialMonth.year);
  const [viewMonth, setViewMonth] = useState(initialMonth.month);
  const [rangeWarning, setRangeWarning] = useState<string | null>(null);

  const blockedSet = useMemo(() => {
    const set = new Set<string>();
    for (const slot of unavailable) {
      if (slot.roomId === 'ALL' || (roomId && slot.roomId === roomId)) {
        set.add(slot.date);
      }
    }
    return set;
  }, [roomId, unavailable]);

  const firstDayOfWeek = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

  const canGoPrev = viewYear > todayY || (viewYear === todayY && viewMonth > todayM - 1);

  const goPrev = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (iso: string, isBlocked: boolean) => {
    setRangeWarning(null);
    if (iso < today) return;

    // Starting fresh or choosing check-in
    if (!checkIn || (checkIn && checkOut) || iso <= checkIn) {
      if (isBlocked) {
        setRangeWarning('That date is unavailable for check-in.');
        return;
      }
      onChangeRange(iso, '');
      return;
    }

    // Choosing check-out (note: check-out morning itself may be an unavailable night for the next guest)
    const nights = expandStayDates(checkIn, iso);
    const conflict = nights.find((d) => blockedSet.has(d));
    if (conflict) {
      setRangeWarning(`Date ${conflict} is unavailable. Please select open dates.`);
      return;
    }
    onChangeRange(checkIn, iso);
  };

  return (
    <div className="w-full rounded-[20px] sm:rounded-[24px] bg-white border border-kokum/10 p-2.5 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3 sm:mb-4">
        <button
          type="button"
          onClick={goPrev}
          disabled={!canGoPrev}
          aria-label="Previous month"
          className="w-11 h-11 rounded-full border border-kokum/15 flex items-center justify-center text-kokum hover:bg-sand/60 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="font-display font-bold text-kokum text-sm sm:text-base">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </div>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next month"
          className="w-11 h-11 rounded-full border border-kokum/15 flex items-center justify-center text-kokum hover:bg-sand/60 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center text-[11px] sm:text-xs font-medium text-ink/60 mb-1.5 sm:mb-2">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
          <div key={`empty-${idx}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const day = idx + 1;
          const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
          const isPast = iso < today;
          const isBlocked = blockedSet.has(iso);
          const isStart = iso === checkIn;
          const isEnd = iso === checkOut;
          const isInRange = Boolean(checkIn && checkOut && iso > checkIn && iso < checkOut);

          // Allow clicking a blocked date ONLY if it is strictly after checkIn (checkout morning) and no in-between night is blocked
          const allowAsCheckout = Boolean(checkIn && !checkOut && iso > checkIn);
          const disabled = isPast || (isBlocked && !allowAsCheckout);

          return (
            <button
              key={iso}
              type="button"
              disabled={disabled}
              onClick={() => handleDayClick(iso, isBlocked)}
              aria-label={`${iso}${isBlocked ? ' unavailable' : isStart ? ' check-in' : isEnd ? ' check-out' : ''}`}
              aria-pressed={isStart || isEnd}
              className={`min-h-[44px] w-full rounded-xl text-xs sm:text-sm font-medium tabular-nums transition-colors flex flex-col items-center justify-center ${
                isStart || isEnd
                  ? 'bg-laterite text-white font-bold shadow-sm'
                  : isInRange
                    ? 'bg-laterite/15 text-kokum font-semibold'
                    : isPast
                      ? 'text-ink/25 cursor-not-allowed'
                      : isBlocked
                        ? 'bg-sand/85 text-ink/40 line-through cursor-not-allowed'
                        : 'text-ink hover:bg-sand/80 cursor-pointer'
              }`}
            >
              <span>{day}</span>
            </button>
          );
        })}
      </div>

      {rangeWarning && (
        <p role="alert" className="mt-3 text-xs font-medium text-hibiscus">
          {rangeWarning}
        </p>
      )}

      <div className="mt-3.5 pt-3 border-t border-kokum/10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink/70">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-laterite inline-block" /> Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-sand border border-ink/15 inline-block" /> Unavailable
        </span>
        <span className="ml-auto text-ink/55">Dates in IST</span>
      </div>
    </div>
  );
}
