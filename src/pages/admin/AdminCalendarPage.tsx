import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { adminApi } from '../../api/client';
import { useScrollLock } from '../../hooks/useMobileUX';
import type { BlockedDate, Booking, Inquiry, Room } from '../../shared/types';
import { expandStayDates, getTodayIST } from '../../shared/validation';
import { DateField, SelectField } from '../../components/ui/FormFields';
import { useAdmin } from './AdminContext';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export function AdminCalendarPage() {
  const { toast, handleAuthError } = useAdmin();
  const today = useMemo(() => getTodayIST(), []);
  const [ty, tm] = today.split('-').map(Number);

  const [year, setYear] = useState(ty);
  const [month, setMonth] = useState(tm - 1);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<BlockedDate[]>([]);
  const [pendingInquiries, setPendingInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  // Block modal
  const [blockModal, setBlockModal] = useState(false);
  const [blockRoomId, setBlockRoomId] = useState('ALL');
  const [blockStart, setBlockStart] = useState(today);
  const [blockEnd, setBlockEnd] = useState(today);
  const [blockReason, setBlockReason] = useState('Maintenance / Host block');
  const [savingBlock, setSavingBlock] = useState(false);

  useScrollLock(blockModal);

  useEffect(() => {
    if (!blockModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBlockModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blockModal]);

  const loadCalendar = useCallback(async () => {
    try {
      const res = await adminApi.getCalendar();
      if (res.data) {
        setRooms(res.data.rooms);
        setBookings(res.data.bookings);
        setBlocks(res.data.blockedDates);
        setPendingInquiries(res.data.pendingInquiries);
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        toast('Could not reach the Sheet. Showing last loaded data.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError, toast]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const iso = `${year}-${pad2(month + 1)}-${pad2(d)}`;
    const dow = new Date(Date.UTC(year, month, d)).getUTCDay();
    return {
      day: d,
      iso,
      isWeekend: dow === 0 || dow === 6,
      isToday: iso === today,
    };
  });

  // Fast cell lookup map: key = `${roomId}|${date}`
  const cellMap = useMemo(() => {
    const map = new Map<
      string,
      {
        kind: 'confirmed' | 'pending' | 'blocked';
        label: string;
        blockRoomId?: string;
        date?: string;
      }
    >();

    // Layer 1: Pending inquiries
    for (const inq of pendingInquiries) {
      if (!inq.CheckIn || !inq.CheckOut || !inq.RoomInterest) continue;
      for (const d of expandStayDates(inq.CheckIn, inq.CheckOut)) {
        map.set(`${inq.RoomInterest}|${d}`, {
          kind: 'pending',
          label: `Pending: ${inq.Name} (${inq.InquiryID})`,
        });
      }
    }

    // Layer 2: Pending / Confirmed bookings
    for (const b of bookings) {
      if (b.Status !== 'Confirmed' && b.Status !== 'Pending') continue;
      for (const d of expandStayDates(b.CheckIn, b.CheckOut)) {
        map.set(`${b.RoomID}|${d}`, {
          kind: b.Status === 'Confirmed' ? 'confirmed' : 'pending',
          label: `${b.Status}: ${b.Name} (${b.BookingID})`,
        });
      }
    }

    // Layer 3: Blocked dates (including ALL)
    for (const bl of blocks) {
      if (bl.RoomID === 'ALL') {
        for (const r of rooms) {
          map.set(`${r.RoomID}|${bl.Date}`, {
            kind: 'blocked',
            label: `Blocked (ALL): ${bl.Reason}`,
            blockRoomId: 'ALL',
            date: bl.Date,
          });
        }
      } else {
        map.set(`${bl.RoomID}|${bl.Date}`, {
          kind: 'blocked',
          label: `Blocked: ${bl.Reason}`,
          blockRoomId: bl.RoomID,
          date: bl.Date,
        });
      }
    }

    return map;
  }, [blocks, bookings, pendingInquiries, rooms]);

  const handleCellClick = async (roomId: string, iso: string) => {
    setConflictMsg(null);
    const existing = cellMap.get(`${roomId}|${iso}`);
    if (existing?.kind === 'blocked' && existing.blockRoomId) {
      try {
        await adminApi.unblockDate(iso, existing.blockRoomId);
        toast(`Unblocked ${iso} (${existing.blockRoomId}). Public calendar updated.`, 'success');
        void loadCalendar();
      } catch (err) {
        if (!handleAuthError(err)) {
          toast(err instanceof Error ? err.message : 'Could not unblock date.', 'error');
        }
      }
      return;
    }

    if (existing?.kind === 'confirmed') {
      toast(existing.label, 'info');
      return;
    }

    // Open block modal pre-filled with clicked room & date
    setBlockRoomId(roomId);
    setBlockStart(iso);
    setBlockEnd(iso);
    setBlockModal(true);
  };

  const submitBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictMsg(null);
    setSavingBlock(true);
    try {
      await adminApi.blockDates({
        roomId: blockRoomId,
        startDate: blockStart,
        endDate: blockEnd,
        reason: blockReason,
      });
      toast('Dates blocked and synced to public calendar.', 'success');
      setBlockModal(false);
      void loadCalendar();
    } catch (err) {
      if (handleAuthError(err)) return;
      const msg = err instanceof Error ? err.message : 'Could not block dates.';
      setConflictMsg(msg);
      toast(msg, 'error');
    } finally {
      setSavingBlock(false);
    }
  };

  const prevMonth = () => {
    if (month === 0) {
      setYear((y) => y - 1);
      setMonth(11);
    } else setMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (month === 11) {
      setYear((y) => y + 1);
      setMonth(0);
    } else setMonth((m) => m + 1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Room Calendar</h1>
          <p className="text-xs text-ink/65">
            Click an open date to block it, or click a red blocked date to remove the block.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="inline-flex items-center rounded-xl bg-white border border-kokum/15 p-0.5 sm:p-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg hover:bg-cream flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 sm:px-3 text-xs font-bold text-kokum whitespace-nowrap">
              {MONTH_NAMES[month]} {year}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-lg hover:bg-cream flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setBlockRoomId('ALL');
              setBlockStart(today);
              setBlockEnd(today);
              setBlockModal(true);
            }}
            className="min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-laterite text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Block Dates
          </button>

          <button
            type="button"
            onClick={() => void loadCalendar()}
            aria-label="Refresh calendar"
            className="min-h-[44px] min-w-[44px] sm:min-h-[42px] sm:min-w-0 px-3 rounded-xl bg-white border border-kokum/15 text-kokum inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {conflictMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-hibiscus/12 border border-hibiscus/30 p-4 text-sm text-hibiscus flex items-center gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{conflictMsg}</span>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-ink/75">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-palm inline-block" /> Confirmed Booking
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-mango inline-block" /> Pending Request
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-laterite inline-block" /> Blocked by Host (click to unblock)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-white border border-kokum/20 inline-block" /> Available
        </span>
      </div>

      {/* Horizontal Month Grid (1 row per room across days 1..31, internal scroll only) */}
      {loading ? (
        <div className="h-64 rounded-2xl bg-white animate-pulse" />
      ) : (
        <div className="rounded-2xl bg-white border border-kokum/10 max-w-full overflow-x-auto shadow-xs">
          <table className="w-full border-collapse min-w-[880px] sm:min-w-[920px] text-xs">
            <thead>
              <tr className="border-b border-kokum/10 bg-cream/70">
                <th className="sticky left-0 z-10 bg-cream p-2.5 sm:p-3 text-left font-display font-bold text-kokum min-w-[116px] sm:min-w-[170px] border-r border-kokum/10 shadow-[2px_0_6px_rgba(74,29,46,0.06)]">
                  Room ({rooms.length})
                </th>
                {days.map((d) => (
                  <th
                    key={d.iso}
                    className={`p-1.5 text-center font-semibold tabular-nums min-w-[30px] ${
                      d.isToday
                        ? 'bg-hibiscus/15 text-hibiscus font-bold'
                        : d.isWeekend
                          ? 'bg-sand/50 text-kokum'
                          : 'text-ink/70'
                    }`}
                  >
                    {pad2(d.day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-kokum/10">
              {rooms.map((room) => (
                <tr key={room.RoomID}>
                  <td className="sticky left-0 z-10 bg-white p-2.5 sm:p-3 border-r border-kokum/10 shadow-[2px_0_6px_rgba(74,29,46,0.06)]">
                    <div className="font-display font-bold text-kokum whitespace-nowrap">
                      Room {room.RoomNumber}
                    </div>
                    <div className="text-[11px] text-ink/60 truncate max-w-[98px] sm:max-w-[150px]">
                      {room.Name}
                    </div>
                  </td>
                  {days.map((d) => {
                    const state = cellMap.get(`${room.RoomID}|${d.iso}`);
                    const bg =
                      state?.kind === 'confirmed'
                        ? 'bg-palm text-white'
                        : state?.kind === 'pending'
                          ? 'bg-mango text-ink'
                          : state?.kind === 'blocked'
                            ? 'bg-laterite text-white'
                            : d.isWeekend
                              ? 'bg-cream/40 hover:bg-sand/70'
                              : 'bg-white hover:bg-sand/60';

                    return (
                      <td key={d.iso} className="p-0.5 text-center border-r border-kokum/5">
                        <button
                          type="button"
                          onClick={() => void handleCellClick(room.RoomID, d.iso)}
                          title={state ? state.label : `Available: Room ${room.RoomNumber} on ${d.iso}`}
                          aria-label={`${room.Name} ${d.iso} ${state ? state.label : 'Available'}`}
                          className={`w-full h-10 rounded-md flex items-center justify-center transition-colors cursor-pointer ${bg}`}
                        >
                          {state?.kind === 'blocked' && <Lock className="w-3 h-3" />}
                          {state?.kind === 'confirmed' && <span className="font-bold">C</span>}
                          {state?.kind === 'pending' && <span className="font-bold">P</span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Active Scheduled Blocks List */}
      <section className="rounded-2xl bg-white border border-kokum/10 p-5">
        <h2 className="font-display font-bold text-base text-kokum mb-3">
          Active Blocked Dates ({blocks.length})
        </h2>
        {blocks.length === 0 ? (
          <p className="text-xs text-ink/60">No dates are manually blocked.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {blocks.map((bl) => (
              <div
                key={`${bl.Date}-${bl.RoomID}`}
                className="rounded-xl bg-cream/65 border border-kokum/10 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-kokum tabular-nums">
                    {bl.Date} · {bl.RoomID}
                  </div>
                  <div className="text-ink/70">{bl.Reason}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.unblockDate(bl.Date, bl.RoomID);
                    toast(`Removed block ${bl.Date}`, 'success');
                    void loadCalendar();
                  }}
                  aria-label={`Remove block ${bl.Date} ${bl.RoomID}`}
                  className="p-2 rounded-lg text-hibiscus hover:bg-hibiscus/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Block Dates Modal (Bottom Sheet on mobile) */}
      {blockModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Block dates"
          className="fixed inset-0 z-50 bg-ink/45 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setBlockModal(false)}
        >
          <form
            onSubmit={submitBlock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-kokum">Block Dates</h2>
              <button
                type="button"
                onClick={() => setBlockModal(false)}
                aria-label="Close"
                className="w-10 h-10 rounded-full hover:bg-sand/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <SelectField
              label="Room"
              value={blockRoomId}
              onChange={setBlockRoomId}
              surface="white"
            >
              <option value="ALL">ALL Rooms (Entire Property)</option>
              {rooms.map((r) => (
                <option key={r.RoomID} value={r.RoomID}>
                  Room {r.RoomNumber} — {r.Name}
                </option>
              ))}
            </SelectField>

            <div className="date-pair-grid">
              <DateField
                label="Start Date"
                required
                value={blockStart}
                onChange={(val) => {
                  setBlockStart(val);
                  if (blockEnd && blockEnd < val) setBlockEnd(val);
                }}
                surface="white"
              />
              <DateField
                label="End Date (Inclusive)"
                required
                min={blockStart}
                value={blockEnd}
                onChange={setBlockEnd}
                surface="white"
              />
            </div>

            <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
              Reason
              <input
                type="text"
                required
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Painting, family gathering, maintenance"
                className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
              />
            </label>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBlockModal(false)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBlock}
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-laterite text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingBlock ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
