import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/client';
import { useScrollLock } from '../../hooks/useMobileUX';
import type { Booking, BookingStatus, PaymentStatus, Room } from '../../shared/types';
import {
  buildWhatsAppUrl,
  calculateNights,
  calculateStayEstimate,
  formatINR,
  formatISTTimestamp,
} from '../../shared/validation';
import { addDaysIso, DateField, SelectField } from '../../components/ui/FormFields';
import { useAdmin } from './AdminContext';

const BOOKING_BADGE: Record<BookingStatus, string> = {
  Pending: 'bg-mango/25 text-ink',
  Confirmed: 'bg-palm/15 text-palm',
  Completed: 'bg-sea/15 text-sea',
  Cancelled: 'bg-ink/10 text-ink/65',
};

const PAYMENT_BADGE: Record<PaymentStatus, string> = {
  Unpaid: 'bg-hibiscus/12 text-hibiscus',
  'Advance Paid': 'bg-mango/25 text-ink',
  Paid: 'bg-palm/15 text-palm',
};

export function AdminBookingsPage() {
  const { user, toast, handleAuthError } = useAdmin();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [roomFilter, setRoomFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Edit / Cancel / Print / New Modals
  const [editing, setEditing] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [printing, setPrinting] = useState<Booking | null>(null);
  const [creating, setCreating] = useState(false);

  const activeFilterCount =
    (statusFilter !== 'All' ? 1 : 0) +
    (paymentFilter !== 'All' ? 1 : 0) +
    (roomFilter !== 'All' ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);

  useScrollLock(Boolean(editing || cancelling || printing || creating || filtersOpen));

  useEffect(() => {
    if (!editing && !cancelling && !printing && !creating && !filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editing) setEditing(null);
      else if (cancelling) setCancelling(null);
      else if (printing) setPrinting(null);
      else if (creating) setCreating(false);
      else if (filtersOpen) setFiltersOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cancelling, creating, editing, filtersOpen, printing]);

  const [newForm, setNewForm] = useState({
    Name: '',
    Phone: '',
    Email: '',
    RoomID: '',
    CheckIn: '',
    CheckOut: '',
    Guests: 2,
    PaymentStatus: 'Unpaid' as PaymentStatus,
    Status: 'Confirmed' as BookingStatus,
    Notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [bRes, rRes] = await Promise.all([adminApi.getBookings(), adminApi.getRooms()]);
      if (bRes.data) setBookings(bRes.data);
      if (rRes.data) {
        setRooms(rRes.data);
        setNewForm((f) => (f.RoomID ? f : { ...f, RoomID: rRes.data![0]?.RoomID || '' }));
      }
      setError(null);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError('Could not reach the Sheet. Showing last loaded data.');
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roomNameMap = useMemo(
    () => new Map(rooms.map((r) => [r.RoomID, `Room ${r.RoomNumber} · ${r.Name}`])),
    [rooms],
  );

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'All' && b.Status !== statusFilter) return false;
      if (paymentFilter !== 'All' && b.PaymentStatus !== paymentFilter) return false;
      if (roomFilter !== 'All' && b.RoomID !== roomFilter) return false;
      if (dateFrom && b.CheckIn < dateFrom) return false;
      if (dateTo && b.CheckIn > dateTo) return false;
      return true;
    });
  }, [bookings, dateFrom, dateTo, paymentFilter, roomFilter, statusFilter]);

  const markAdvanceReceived = async (b: Booking) => {
    try {
      const res = await adminApi.updateBooking(b.BookingID, { PaymentStatus: 'Advance Paid' });
      if (res.data) {
        setBookings((list) => list.map((x) => (x.BookingID === b.BookingID ? res.data! : x)));
      }
      toast(`${b.BookingID} marked Advance Paid.`, 'success');
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Update failed.', 'error');
      }
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const res = await adminApi.updateBooking(editing.BookingID, {
        Status: editing.Status,
        PaymentStatus: editing.PaymentStatus,
        RoomTotal: editing.RoomTotal,
        Taxes: editing.Taxes,
        Total: editing.Total,
        Notes: editing.Notes,
      });
      if (res.data) {
        setBookings((list) =>
          list.map((x) => (x.BookingID === editing.BookingID ? res.data! : x)),
        );
      }
      setEditing(null);
      toast('Booking updated in Sheet.', 'success');
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Could not update booking.', 'error');
      }
    }
  };

  const submitCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelling || !cancelReason.trim()) return;
    const stamp = formatISTTimestamp().replace('T', ' ');
    const noteLine = `[Cancelled ${stamp} by ${user?.username || 'host'}] ${cancelReason.trim()}`;
    const mergedNotes = cancelling.Notes ? `${cancelling.Notes}\n${noteLine}` : noteLine;
    try {
      const res = await adminApi.updateBooking(cancelling.BookingID, {
        Status: 'Cancelled',
        Notes: mergedNotes,
      });
      if (res.data) {
        setBookings((list) =>
          list.map((x) => (x.BookingID === cancelling.BookingID ? res.data! : x)),
        );
      }
      setCancelling(null);
      setCancelReason('');
      toast('Booking cancelled and reason logged.', 'info');
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Cancellation failed.', 'error');
      }
    }
  };

  const submitNewBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const room = rooms.find((r) => r.RoomID === newForm.RoomID);
    const nights = calculateNights(newForm.CheckIn, newForm.CheckOut);
    if (!room || nights <= 0) {
      toast('Choose a room and valid check-in/check-out dates.', 'error');
      return;
    }
    const est = calculateStayEstimate(room.OfferPrice, room.Taxes, nights);
    try {
      await adminApi.createBooking({
        ...newForm,
        Nights: nights,
        RoomTotal: est.roomTotal,
        Taxes: est.taxesTotal,
        Total: est.total,
      });
      toast('Manual booking added.', 'success');
      setCreating(false);
      void loadData();
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Could not create booking.', 'error');
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Bookings</h1>
          <p className="text-xs text-ink/65">{filtered.length} bookings shown</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-[44px] md:min-h-[42px] px-4 rounded-xl bg-laterite text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Manual Booking
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-[44px] md:min-h-[42px] px-3.5 rounded-xl bg-white border border-kokum/15 text-xs font-semibold text-kokum inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="no-print rounded-2xl bg-hibiscus/10 text-hibiscus px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Mobile Filters Trigger Bar */}
      <div className="no-print md:hidden flex items-center justify-between gap-2 rounded-2xl bg-white border border-kokum/10 p-3">
        <span className="text-xs text-ink/70 font-medium truncate">
          {activeFilterCount > 0 ? `${activeFilterCount} filter${activeFilterCount > 1 ? 's' : ''} active` : 'Showing all bookings'}
        </span>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
            activeFilterCount > 0
              ? 'bg-laterite text-white border-laterite'
              : 'bg-cream/60 text-kokum border-kokum/15'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-laterite text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Desktop Inline Filters */}
      <div className="no-print hidden md:grid rounded-2xl bg-white border border-kokum/10 p-4 md:grid-cols-[repeat(5,minmax(0,1fr))] gap-2.5">
        <SelectField
          ariaLabel="Filter booking status"
          value={statusFilter}
          onChange={setStatusFilter}
          compactDesktop
          surface="cream"
        >
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </SelectField>

        <SelectField
          ariaLabel="Filter payment status"
          value={paymentFilter}
          onChange={setPaymentFilter}
          compactDesktop
          surface="cream"
        >
          <option value="All">All Payments</option>
          <option value="Unpaid">Unpaid</option>
          <option value="Advance Paid">Advance Paid</option>
          <option value="Paid">Paid</option>
        </SelectField>

        <SelectField
          ariaLabel="Filter room"
          value={roomFilter}
          onChange={setRoomFilter}
          compactDesktop
          surface="cream"
        >
          <option value="All">All Rooms</option>
          {rooms.map((r) => (
            <option key={r.RoomID} value={r.RoomID}>
              Room {r.RoomNumber}
            </option>
          ))}
        </SelectField>

        <DateField
          ariaLabel="Check-in from"
          placeholder="From date"
          value={dateFrom}
          onChange={setDateFrom}
          compactDesktop
          surface="cream"
          allowClear
        />
        <DateField
          ariaLabel="Check-in to"
          placeholder="To date"
          value={dateTo}
          min={dateFrom || undefined}
          onChange={setDateTo}
          compactDesktop
          surface="cream"
          allowClear
        />
      </div>

      {/* Desktop Table */}
      {loading ? (
        <div className="no-print h-64 rounded-2xl bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="no-print rounded-2xl bg-white border border-kokum/10 p-10 text-center text-sm text-ink/70">
          No bookings found for these filters.
        </div>
      ) : (
        <>
          <div className="no-print hidden md:block rounded-2xl bg-white border border-kokum/10 overflow-x-auto shadow-xs">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-kokum/10 bg-cream/60 text-xs font-semibold text-kokum/75">
                  <th className="p-3">ID</th>
                  <th className="p-3">Guest</th>
                  <th className="p-3">Room</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">Nights</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3">Payment</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kokum/8">
                {filtered.map((b) => (
                  <tr key={b.BookingID} className="hover:bg-cream/50">
                    <td className="p-3 font-mono text-xs font-semibold text-laterite whitespace-nowrap">
                      {b.BookingID}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-kokum">{b.Name}</div>
                      <div className="text-xs text-ink/60 tabular-nums">{b.Phone}</div>
                    </td>
                    <td className="p-3 text-xs font-medium">{roomNameMap.get(b.RoomID) || b.RoomID}</td>
                    <td className="p-3 text-xs tabular-nums whitespace-nowrap">
                      {b.CheckIn} → {b.CheckOut}
                    </td>
                    <td className="p-3 text-xs tabular-nums">{b.Nights}</td>
                    <td className="p-3 text-right font-bold text-kokum tabular-nums whitespace-nowrap">
                      {formatINR(b.Total)}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${PAYMENT_BADGE[b.PaymentStatus]}`}
                      >
                        {b.PaymentStatus}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${BOOKING_BADGE[b.Status]}`}
                      >
                        {b.Status}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {b.PaymentStatus === 'Unpaid' && b.Status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => void markAdvanceReceived(b)}
                            title="Mark advance received"
                            aria-label={`Mark advance received for ${b.BookingID}`}
                            className="p-2 rounded-lg bg-palm/10 text-palm hover:bg-palm hover:text-white cursor-pointer"
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditing({ ...b })}
                          aria-label={`Edit ${b.BookingID}`}
                          className="p-2 rounded-lg bg-cream text-kokum hover:bg-sand cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {b.Status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => setCancelling(b)}
                            aria-label={`Cancel ${b.BookingID}`}
                            className="p-2 rounded-lg bg-hibiscus/10 text-hibiscus hover:bg-hibiscus hover:text-white cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrinting(b)}
                          aria-label={`Print confirmation for ${b.BookingID}`}
                          className="p-2 rounded-lg bg-sea/10 text-sea hover:bg-sea hover:text-white cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="no-print md:hidden space-y-3">
            {filtered.map((b) => (
              <div
                key={b.BookingID}
                className="rounded-2xl bg-white border border-kokum/10 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-laterite">{b.BookingID}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${BOOKING_BADGE[b.Status]}`}>
                    {b.Status}
                  </span>
                </div>
                <div className="font-display font-bold text-kokum">{b.Name}</div>
                <div className="text-xs text-ink/75 tabular-nums">
                  {roomNameMap.get(b.RoomID) || b.RoomID} · {b.CheckIn} → {b.CheckOut} ({b.Nights}n)
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-kokum/10">
                  <span className="font-bold text-kokum tabular-nums">{formatINR(b.Total)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${PAYMENT_BADGE[b.PaymentStatus]}`}>
                    {b.PaymentStatus}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <a
                    href={`tel:+91${b.Phone}`}
                    className="min-h-[44px] rounded-xl bg-laterite text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" /> Call
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      b.Phone,
                      `Namaste ${b.Name}! Regarding your booking (${b.BookingID}) at Bhosale Holiday and Stay (${b.CheckIn} to ${b.CheckOut}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] rounded-xl bg-palm text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" /> WhatsApp
                  </a>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing({ ...b })}
                    className="min-h-[44px] px-3.5 rounded-xl bg-cream text-kokum text-xs font-semibold cursor-pointer"
                  >
                    Edit
                  </button>
                  {b.PaymentStatus === 'Unpaid' && b.Status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => void markAdvanceReceived(b)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-palm/15 text-palm text-xs font-semibold cursor-pointer"
                    >
                      Mark Advance
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPrinting(b)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-sea/12 text-sea text-xs font-semibold cursor-pointer"
                  >
                    Print Slip
                  </button>
                  {b.Status !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => setCancelling(b)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-hibiscus/10 text-hibiscus text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Mobile Filters Bottom Sheet */}
      {filtersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter bookings"
          className="no-print md:hidden fixed inset-0 z-50 bg-ink/45 flex items-end"
          onClick={() => setFiltersOpen(false)}
        >
          <div
            className="w-full rounded-t-[24px] bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-kokum/10">
              <h2 className="font-display font-bold text-lg text-kokum">Filter Bookings</h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="w-10 h-10 rounded-full bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <SelectField
                label="Booking Status"
                value={statusFilter}
                onChange={setStatusFilter}
                surface="white"
              >
                <option value="All">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </SelectField>

              <SelectField
                label="Payment Status"
                value={paymentFilter}
                onChange={setPaymentFilter}
                surface="white"
              >
                <option value="All">All Payments</option>
                <option value="Unpaid">Unpaid</option>
                <option value="Advance Paid">Advance Paid</option>
                <option value="Paid">Paid</option>
              </SelectField>

              <SelectField
                label="Room"
                value={roomFilter}
                onChange={setRoomFilter}
                surface="white"
              >
                <option value="All">All Rooms</option>
                {rooms.map((r) => (
                  <option key={r.RoomID} value={r.RoomID}>
                    Room {r.RoomNumber}
                  </option>
                ))}
              </SelectField>

              <div className="date-pair-grid">
                <DateField
                  label="Check-in From"
                  value={dateFrom}
                  onChange={setDateFrom}
                  surface="white"
                  allowClear
                />
                <DateField
                  label="Check-in To"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={setDateTo}
                  surface="white"
                  allowClear
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('All');
                  setPaymentFilter('All');
                  setRoomFilter('All');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="min-h-[46px] rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="min-h-[46px] rounded-xl bg-laterite text-white text-xs font-bold cursor-pointer"
              >
                Show {filtered.length} Results
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Booking Modal (Bottom Sheet on mobile) */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-ink/45 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setEditing(null)}
        >
          <form
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-kokum">
                Edit {editing.BookingID}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="w-10 h-10 rounded-full hover:bg-sand/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <SelectField
                label="Status"
                value={editing.Status}
                onChange={(val) => setEditing({ ...editing, Status: val as BookingStatus })}
                surface="white"
              >
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </SelectField>

              <SelectField
                label="Payment"
                value={editing.PaymentStatus}
                onChange={(val) => setEditing({ ...editing, PaymentStatus: val as PaymentStatus })}
                surface="white"
              >
                <option value="Unpaid">Unpaid</option>
                <option value="Advance Paid">Advance Paid</option>
                <option value="Paid">Paid</option>
              </SelectField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Room Total
                <input
                  type="number"
                  inputMode="numeric"
                  value={editing.RoomTotal}
                  onChange={(e) => {
                    const rt = Number(e.target.value) || 0;
                    setEditing({ ...editing, RoomTotal: rt, Total: rt + editing.Taxes });
                  }}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[48px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3 text-[16px] md:text-sm tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Taxes
                <input
                  type="number"
                  inputMode="numeric"
                  value={editing.Taxes}
                  onChange={(e) => {
                    const tx = Number(e.target.value) || 0;
                    setEditing({ ...editing, Taxes: tx, Total: editing.RoomTotal + tx });
                  }}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[48px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3 text-[16px] md:text-sm tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Total (₹)
                <input
                  type="number"
                  inputMode="numeric"
                  value={editing.Total}
                  onChange={(e) => setEditing({ ...editing, Total: Number(e.target.value) || 0 })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[48px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3 text-[16px] md:text-sm tabular-nums font-bold"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-kokum">
              Notes
              <textarea
                rows={3}
                value={editing.Notes}
                onChange={(e) => setEditing({ ...editing, Notes: e.target.value })}
                className="mt-1 w-full rounded-xl border border-kokum/15 p-2.5 text-base md:text-xs"
              />
            </label>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-laterite text-white text-xs font-bold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel with Reason Modal (Bottom Sheet on mobile) */}
      {cancelling && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-ink/45 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setCancelling(null)}
        >
          <form
            onSubmit={submitCancel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 space-y-4 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-hibiscus">
                Cancel Booking {cancelling.BookingID}
              </h2>
              <button
                type="button"
                onClick={() => setCancelling(null)}
                aria-label="Close"
                className="w-10 h-10 rounded-full hover:bg-sand/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-ink/75">
              Please record a brief reason. This is saved in the booking’s Notes column.
            </p>
            <textarea
              rows={3}
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Guest changed travel plan / No-show..."
              className="w-full rounded-xl border border-kokum/15 p-3 text-base md:text-sm"
            />
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelling(null)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="submit"
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-hibiscus text-white text-xs font-bold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Manual Booking Modal (Bottom Sheet on mobile) */}
      {creating && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 bg-ink/45 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setCreating(false)}
        >
          <form
            onSubmit={submitNewBooking}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 space-y-3.5 shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-kokum">Manual Booking</h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                aria-label="Close"
                className="w-10 h-10 rounded-full hover:bg-sand/60 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
              Guest Full Name
              <input
                type="text"
                required
                autoComplete="name"
                placeholder="Guest full name"
                value={newForm.Name}
                onChange={(e) => setNewForm({ ...newForm, Name: e.target.value })}
                className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
              />
            </label>
            <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
              Mobile Number
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="10-digit mobile"
                value={newForm.Phone}
                onChange={(e) => setNewForm({ ...newForm, Phone: e.target.value })}
                className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums"
              />
            </label>
            <SelectField
              label="Room"
              value={newForm.RoomID}
              onChange={(val) => setNewForm({ ...newForm, RoomID: val })}
              surface="white"
            >
              {rooms.map((r) => (
                <option key={r.RoomID} value={r.RoomID}>
                  Room {r.RoomNumber} — {r.Name}
                </option>
              ))}
            </SelectField>
            <div className="date-pair-grid">
              <DateField
                label="Check-in"
                required
                value={newForm.CheckIn}
                onChange={(val) => {
                  const nextOut =
                    val && (!newForm.CheckOut || val >= newForm.CheckOut)
                      ? addDaysIso(val, 1)
                      : newForm.CheckOut;
                  setNewForm({ ...newForm, CheckIn: val, CheckOut: nextOut });
                }}
                surface="white"
              />
              <DateField
                label="Check-out"
                required
                min={newForm.CheckIn ? addDaysIso(newForm.CheckIn, 1) : undefined}
                value={newForm.CheckOut}
                onChange={(val) => setNewForm({ ...newForm, CheckOut: val })}
                surface="white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Guests
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  value={newForm.Guests}
                  onChange={(e) => setNewForm({ ...newForm, Guests: Number(e.target.value) || 2 })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums"
                />
              </label>
              <SelectField
                label="Payment Status"
                value={newForm.PaymentStatus}
                onChange={(val) =>
                  setNewForm({ ...newForm, PaymentStatus: val as PaymentStatus })
                }
                surface="white"
              >
                <option value="Unpaid">Unpaid</option>
                <option value="Advance Paid">Advance Paid</option>
                <option value="Paid">Paid</option>
              </SelectField>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-laterite text-white text-xs font-bold cursor-pointer"
              >
                Save Booking
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Guest Booking Confirmation Modal (Bottom Sheet on mobile) */}
      {printing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Printable booking confirmation"
          className="fixed inset-0 z-50 bg-ink/55 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setPrinting(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-7 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-start justify-between border-b border-kokum/15 pb-4 gap-2">
              <div>
                <h2 className="font-display font-extrabold text-xl text-kokum">
                  Bhosale Holiday and Stay
                </h2>
                <p className="text-xs text-ink/65">
                  Ratnagiri, Maharashtra · Booking Confirmation Slip
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-laterite shrink-0">
                {printing.BookingID}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-ink/55">Guest Name</div>
                <div className="font-semibold text-kokum">{printing.Name}</div>
              </div>
              <div>
                <div className="text-xs text-ink/55">Mobile</div>
                <div className="font-semibold tabular-nums">{printing.Phone}</div>
              </div>
              <div>
                <div className="text-xs text-ink/55">Room</div>
                <div className="font-semibold">
                  {roomNameMap.get(printing.RoomID) || printing.RoomID}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink/55">Guests</div>
                <div className="font-semibold">{printing.Guests}</div>
              </div>
              <div>
                <div className="text-xs text-ink/55">Check-in (12:00 PM)</div>
                <div className="font-semibold tabular-nums">{printing.CheckIn}</div>
              </div>
              <div>
                <div className="text-xs text-ink/55">Check-out (10:00 AM)</div>
                <div className="font-semibold tabular-nums">{printing.CheckOut}</div>
              </div>
            </div>

            <div className="rounded-xl bg-cream p-4 text-sm space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Room Total ({printing.Nights} nights)</span>
                <span>{formatINR(printing.RoomTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Taxes &amp; Fees</span>
                <span>{formatINR(printing.Taxes)}</span>
              </div>
              <div className="flex justify-between font-bold text-kokum pt-1.5 border-t border-kokum/10">
                <span>Total ({printing.PaymentStatus})</span>
                <span>{formatINR(printing.Total)}</span>
              </div>
            </div>

            <p className="text-xs text-ink/70 leading-relaxed">
              <strong>Check-in Reminder:</strong> Original Aadhaar or Driving Licence required for
              all adult guests (local IDs not accepted). Bookings are non-refundable. Host Susmej
              greets guests in person at check-in.
            </p>

            <div className="no-print grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPrinting(null)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-kokum text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print Confirmation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
