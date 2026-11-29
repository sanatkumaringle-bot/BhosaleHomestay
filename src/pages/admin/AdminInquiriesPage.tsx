import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  ShieldBan,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { adminApi, ApiClientError } from '../../api/client';
import { addDaysIso, DateField, SelectField } from '../../components/ui/FormFields';
import { useScrollLock } from '../../hooks/useMobileUX';
import type { Booking, Inquiry, InquiryStatus, Room, SettingsRow } from '../../shared/types';
import {
  buildWhatsAppUrl,
  calculateNights,
  calculateStayEstimate,
  escapeCsvCell,
  formatINR,
  formatISTTimestamp,
} from '../../shared/validation';
import { useAdmin } from './AdminContext';

const STATUS_BADGE: Record<InquiryStatus, string> = {
  New: 'bg-mango text-ink',
  Contacted: 'bg-sea/15 text-sea',
  Confirmed: 'bg-palm/15 text-palm',
  Cancelled: 'bg-ink/10 text-ink/70',
  Spam: 'bg-hibiscus/15 text-hibiscus',
};

const PAGE_SIZE = 25;

export function AdminInquiriesPage() {
  const { user, toast, handleAuthError, refreshNewCount } = useAdmin();
  const [searchParams] = useSearchParams();

  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') || 'All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [roomFilter, setRoomFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Selection & Side Panel
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Convert to Booking Modal
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertRoomId, setConvertRoomId] = useState('');
  const [convertCheckIn, setConvertCheckIn] = useState('');
  const [convertCheckOut, setConvertCheckOut] = useState('');
  const [convertGuests, setConvertGuests] = useState(2);
  const [convertPayment, setConvertPayment] = useState<Booking['PaymentStatus']>('Unpaid');
  const [convertNotes, setConvertNotes] = useState('');
  const [converting, setConverting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [inqRes, roomsRes, setRes] = await Promise.all([
        adminApi.getInquiries(),
        adminApi.getRooms(),
        adminApi.getSettings(),
      ]);
      if (inqRes.data) setInquiries(inqRes.data);
      if (roomsRes.data) setRooms(roomsRes.data);
      if (setRes.data) {
        const map: Record<string, string> = {};
        (setRes.data as SettingsRow[]).forEach((r) => {
          map[r.Key] = r.Value;
        });
        setTemplates(map);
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

  const activeInquiry = useMemo(
    () => inquiries.find((i) => i.InquiryID === activeId) || null,
    [activeId, inquiries],
  );

  const activeFilterCount =
    (statusFilter !== 'All' ? 1 : 0) +
    (typeFilter !== 'All' ? 1 : 0) +
    (sourceFilter !== 'All' ? 1 : 0) +
    (roomFilter !== 'All' ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);

  useScrollLock(Boolean(activeInquiry || convertOpen || filtersOpen));

  useEffect(() => {
    if (!activeInquiry && !convertOpen && !filtersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (convertOpen) setConvertOpen(false);
      else if (filtersOpen) setFiltersOpen(false);
      else if (activeInquiry) setActiveId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeInquiry, convertOpen, filtersOpen]);

  // Prepare default WhatsApp message when opening side panel
  useEffect(() => {
    if (!activeInquiry) return;
    const rawTpl =
      templates.reply_available ||
      'Namaste {name}! Replying from Bhosale Holiday and Stay regarding {room} ({checkIn} to {checkOut}).';
    const roomObj = rooms.find((r) => r.RoomID === activeInquiry.RoomInterest);
    const filled = rawTpl
      .replace(/\{name\}/gi, activeInquiry.Name)
      .replace(/\{room\}/gi, roomObj ? `${roomObj.Name} (${roomObj.RoomNumber})` : activeInquiry.RoomInterest || 'our room')
      .replace(/\{checkIn\}/gi, activeInquiry.CheckIn || 'your dates')
      .replace(/\{checkOut\}/gi, activeInquiry.CheckOut || '');
    setWaMessage(filled);
  }, [activeInquiry, rooms, templates.reply_available]);

  const applyTemplate = (key: 'reply_available' | 'reply_full' | 'reply_id') => {
    if (!activeInquiry) return;
    const fallbackMap = {
      reply_available: `Namaste ${activeInquiry.Name}! Good news — the requested room is available for ${activeInquiry.CheckIn} to ${activeInquiry.CheckOut}.`,
      reply_full: `Namaste ${activeInquiry.Name}! Sorry, the requested dates are full. Let us know if nearby dates work.`,
      reply_id: `Namaste ${activeInquiry.Name}! Reminder: carry original Aadhaar or Driving Licence (no local IDs). Check-in is 12 PM.`,
    };
    const raw = templates[key] || fallbackMap[key];
    const roomObj = rooms.find((r) => r.RoomID === activeInquiry.RoomInterest);
    setWaMessage(
      raw
        .replace(/\{name\}/gi, activeInquiry.Name)
        .replace(/\{room\}/gi, roomObj ? `${roomObj.Name} (${roomObj.RoomNumber})` : activeInquiry.RoomInterest || 'room')
        .replace(/\{checkIn\}/gi, activeInquiry.CheckIn || '')
        .replace(/\{checkOut\}/gi, activeInquiry.CheckOut || ''),
    );
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (statusFilter !== 'All' && i.Status !== statusFilter) return false;
      if (typeFilter !== 'All' && i.Type !== typeFilter) return false;
      if (sourceFilter !== 'All' && i.Source !== sourceFilter) return false;
      if (roomFilter !== 'All' && i.RoomInterest !== roomFilter) return false;
      const createdDay = String(i.CreatedAt || '').slice(0, 10);
      if (dateFrom && createdDay < dateFrom) return false;
      if (dateTo && createdDay > dateTo) return false;
      if (q) {
        const hay = `${i.InquiryID} ${i.Name} ${i.Phone} ${i.Email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dateFrom, dateTo, inquiries, roomFilter, search, sourceFilter, statusFilter, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Optimistic single-click status change with conflict reload & rollback
  const updateStatus = async (inq: Inquiry, nextStatus: InquiryStatus) => {
    const previous = inquiries;
    setInquiries((list) =>
      list.map((row) => (row.InquiryID === inq.InquiryID ? { ...row, Status: nextStatus } : row)),
    );

    try {
      const res = await adminApi.updateInquiry(
        inq.InquiryID,
        { Status: nextStatus },
        inq.LastUpdated,
      );
      if (res.data) {
        setInquiries((list) =>
          list.map((row) => (row.InquiryID === inq.InquiryID ? res.data! : row)),
        );
      }
      toast(`Marked ${inq.InquiryID} as ${nextStatus}`, 'success');
      void refreshNewCount();
    } catch (err) {
      setInquiries(previous);
      if (handleAuthError(err)) return;
      if (err instanceof ApiClientError && err.conflict) {
        toast('Someone updated this, reloading...', 'error');
        void loadData();
      } else {
        toast(err instanceof Error ? err.message : 'Status update failed.', 'error');
      }
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry || !noteInput.trim()) return;
    setSavingNote(true);
    const stamp = formatISTTimestamp().replace('T', ' ');
    const author = user?.username || 'host';
    const entry = `[${stamp} · ${author}] ${noteInput.trim()}`;
    const combined = activeInquiry.Notes ? `${activeInquiry.Notes}\n${entry}` : entry;

    try {
      const res = await adminApi.updateInquiry(
        activeInquiry.InquiryID,
        { Notes: combined },
        activeInquiry.LastUpdated,
      );
      if (res.data) {
        setInquiries((list) =>
          list.map((row) => (row.InquiryID === activeInquiry.InquiryID ? res.data! : row)),
        );
      }
      setNoteInput('');
      toast('Note saved to Sheet.', 'success');
    } catch (err) {
      if (handleAuthError(err)) return;
      if (err instanceof ApiClientError && err.conflict) {
        toast('Someone updated this, reloading...', 'error');
        void loadData();
      } else {
        toast(err instanceof Error ? err.message : 'Could not save note.', 'error');
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleBulkStatus = async (status: InquiryStatus) => {
    const items = inquiries
      .filter((i) => selectedIds.has(i.InquiryID))
      .map((i) => ({ id: i.InquiryID, expectedLastUpdated: i.LastUpdated }));
    if (items.length === 0) return;

    try {
      await adminApi.bulkUpdateInquiries(items, status);
      toast(`Updated ${items.length} inquiries to ${status}.`, 'success');
      setSelectedIds(new Set());
      void loadData();
      void refreshNewCount();
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Bulk update failed.', 'error');
      }
    }
  };

  const exportCsv = () => {
    const headers = [
      'InquiryID',
      'CreatedAt',
      'Type',
      'Name',
      'Phone',
      'Email',
      'CheckIn',
      'CheckOut',
      'Guests',
      'RoomInterest',
      'Source',
      'Status',
      'Message',
      'Notes',
    ];
    const lines = [
      headers.join(','),
      ...filtered.map((row) =>
        [
          row.InquiryID,
          row.CreatedAt,
          row.Type,
          row.Name,
          row.Phone,
          row.Email,
          row.CheckIn,
          row.CheckOut,
          row.Guests,
          row.RoomInterest,
          row.Source,
          row.Status,
          row.Message,
          row.Notes,
        ]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhosale-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openConvertModal = (inq: Inquiry) => {
    setConvertRoomId(inq.RoomInterest || rooms[0]?.RoomID || 'R105');
    setConvertCheckIn(inq.CheckIn || '');
    setConvertCheckOut(inq.CheckOut || '');
    setConvertGuests(inq.Guests || 2);
    setConvertPayment('Unpaid');
    setConvertNotes(inq.Message || '');
    setConvertOpen(true);
  };

  const convertRoom = rooms.find((r) => r.RoomID === convertRoomId);
  const convertNights = calculateNights(convertCheckIn, convertCheckOut);
  const convertEst = convertRoom
    ? calculateStayEstimate(convertRoom.OfferPrice, convertRoom.Taxes, convertNights)
    : { roomTotal: 0, taxesTotal: 0, total: 0 };

  const submitConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInquiry) return;
    setConverting(true);
    try {
      await adminApi.convertInquiryToBooking({
        inquiryId: activeInquiry.InquiryID,
        expectedLastUpdated: activeInquiry.LastUpdated,
        roomId: convertRoomId,
        checkIn: convertCheckIn,
        checkOut: convertCheckOut,
        guests: convertGuests,
        name: activeInquiry.Name,
        phone: activeInquiry.Phone,
        email: activeInquiry.Email,
        roomTotal: convertEst.roomTotal,
        taxes: convertEst.taxesTotal,
        total: convertEst.total,
        paymentStatus: convertPayment,
        notes: convertNotes,
      });
      toast('Converted to Confirmed Booking!', 'success');
      setConvertOpen(false);
      void loadData();
      void refreshNewCount();
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Conversion failed.', 'error');
      }
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Inquiries</h1>
          <p className="text-xs text-ink/65">
            {filtered.length} matching records · Click any row to open details
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="min-h-[44px] md:min-h-[40px] px-3.5 rounded-xl bg-white border border-kokum/15 text-xs font-semibold text-kokum inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="min-h-[44px] md:min-h-[40px] px-3.5 rounded-xl bg-white border border-kokum/15 text-xs font-semibold text-kokum inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-hibiscus/10 text-hibiscus px-4 py-3 text-sm font-medium">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl bg-white border border-kokum/10 p-3.5 md:p-4 space-y-3">
        {/* Mobile compact Search + Filters button */}
        <div className="flex md:hidden items-center gap-2">
          <label className="relative flex-1 min-w-0 block">
            <Search className="w-4 h-4 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, ID..."
              aria-label="Search inquiries"
              className="w-full min-h-[48px] pl-9 pr-3 rounded-xl bg-cream/60 border border-kokum/12 text-base"
            />
          </label>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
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

        {/* Desktop inline filters */}
        <div className="hidden md:grid md:grid-cols-[repeat(6,minmax(0,1fr))] gap-2.5">
          <label className="md:col-span-2 relative block min-w-0">
            <Search className="w-4 h-4 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, or ID..."
              aria-label="Search inquiries"
              className="w-full min-w-0 min-h-[42px] pl-9 pr-3 rounded-xl bg-cream/60 border border-kokum/12 text-sm"
            />
          </label>

          <SelectField
            ariaLabel="Filter by status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            compactDesktop
            surface="cream"
          >
            <option value="All">All Statuses</option>
            {(['New', 'Contacted', 'Confirmed', 'Cancelled', 'Spam'] as InquiryStatus[]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </SelectField>

          <SelectField
            ariaLabel="Filter by type"
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(1);
            }}
            compactDesktop
            surface="cream"
          >
            <option value="All">All Types</option>
            <option value="Booking Request">Booking Request</option>
            <option value="Enquiry">Enquiry</option>
          </SelectField>

          <SelectField
            ariaLabel="Filter by source"
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val);
              setPage(1);
            }}
            compactDesktop
            surface="cream"
          >
            <option value="All">All Sources</option>
            <option value="Home search bar">Home search bar</option>
            <option value="Book page">Book page</option>
            <option value="Room page">Room page</option>
            <option value="Contact page">Contact page</option>
          </SelectField>

          <SelectField
            ariaLabel="Filter by room"
            value={roomFilter}
            onChange={(val) => {
              setRoomFilter(val);
              setPage(1);
            }}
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
        </div>

        <div className="hidden md:flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="grid grid-cols-[repeat(2,minmax(0,180px))] items-end gap-2.5 text-xs">
            <DateField
              label="From"
              value={dateFrom}
              onChange={(val) => {
                setDateFrom(val);
                setPage(1);
              }}
              placeholder="Any date"
              compactDesktop
              surface="cream"
              showLabelIcon={false}
              allowClear
            />
            <DateField
              label="To"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(val) => {
                setDateTo(val);
                setPage(1);
              }}
              placeholder="Any date"
              compactDesktop
              surface="cream"
              showLabelIcon={false}
              allowClear
            />
          </div>

          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-kokum">{selectedIds.size} selected:</span>
              {(['Contacted', 'Cancelled', 'Spam'] as InquiryStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleBulkStatus(st)}
                  className="px-3 py-1.5 rounded-lg bg-kokum text-white font-semibold cursor-pointer"
                >
                  Mark {st}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Solid White Desktop Table + Stacked Mobile Cards */}
      {loading ? (
        <div className="h-64 rounded-2xl bg-white animate-pulse" />
      ) : paginated.length === 0 ? (
        <div className="rounded-2xl bg-white border border-kokum/10 p-10 text-center text-sm text-ink/70">
          No inquiries match the current filters.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-2xl bg-white border border-kokum/10 overflow-x-auto shadow-xs">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-kokum/10 bg-cream/60 text-xs font-semibold text-kokum/75">
                  <th className="p-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all on page"
                      checked={
                        paginated.length > 0 &&
                        paginated.every((r) => selectedIds.has(r.InquiryID))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(paginated.map((r) => r.InquiryID)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                    />
                  </th>
                  <th className="p-3">ID</th>
                  <th className="p-3">Received</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">Guests</th>
                  <th className="p-3">Room</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kokum/8">
                {paginated.map((row) => (
                  <tr
                    key={row.InquiryID}
                    onClick={() => setActiveId(row.InquiryID)}
                    className={`cursor-pointer transition-colors ${
                      row.Status === 'New'
                        ? 'bg-mango/10 hover:bg-mango/18'
                        : 'hover:bg-cream/60'
                    }`}
                  >
                    <td className="p-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.InquiryID}`}
                        checked={selectedIds.has(row.InquiryID)}
                        onChange={(e) => {
                          const next = new Set(selectedIds);
                          if (e.target.checked) next.add(row.InquiryID);
                          else next.delete(row.InquiryID);
                          setSelectedIds(next);
                        }}
                      />
                    </td>
                    <td className="p-3 font-mono text-xs font-semibold text-laterite whitespace-nowrap">
                      {row.InquiryID}
                    </td>
                    <td className="p-3 text-xs text-ink/70 tabular-nums whitespace-nowrap">
                      {row.CreatedAt.replace('T', ' ').slice(0, 16)}
                    </td>
                    <td className="p-3 font-semibold text-kokum">{row.Name}</td>
                    <td className="p-3 text-xs tabular-nums whitespace-nowrap">{row.Phone}</td>
                    <td className="p-3 text-xs tabular-nums whitespace-nowrap">
                      {row.CheckIn && row.CheckOut ? `${row.CheckIn} → ${row.CheckOut}` : '—'}
                    </td>
                    <td className="p-3 text-xs tabular-nums">{row.Guests || '—'}</td>
                    <td className="p-3 text-xs whitespace-nowrap">{row.RoomInterest || '—'}</td>
                    <td className="p-3 text-xs whitespace-nowrap">{row.Type}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_BADGE[row.Status]}`}
                      >
                        {row.Status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {paginated.map((row) => (
              <div
                key={row.InquiryID}
                onClick={() => setActiveId(row.InquiryID)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveId(row.InquiryID);
                  }
                }}
                className={`w-full text-left rounded-2xl border p-4 space-y-2.5 cursor-pointer ${
                  row.Status === 'New'
                    ? 'bg-mango/12 border-mango/40'
                    : 'bg-white border-kokum/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-laterite">
                    {row.InquiryID}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[row.Status]}`}
                  >
                    {row.Status}
                  </span>
                </div>
                <div className="font-display font-bold text-kokum">{row.Name}</div>
                <div className="text-xs text-ink/75 tabular-nums">
                  {row.RoomInterest || 'General'} ·{' '}
                  {row.CheckIn && row.CheckOut ? `${row.CheckIn} → ${row.CheckOut}` : row.Type}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-kokum/10">
                  <a
                    href={`tel:+91${row.Phone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="min-h-[44px] rounded-xl bg-laterite text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" /> Call
                  </a>
                  <a
                    href={buildWhatsAppUrl(
                      row.Phone,
                      `Namaste ${row.Name}! Replying from Bhosale Holiday and Stay regarding your inquiry (${row.InquiryID}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="min-h-[44px] rounded-xl bg-palm text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" /> WhatsApp
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-ink/70">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="min-h-[38px] px-3 rounded-lg bg-white border border-kokum/15 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-[38px] px-3 rounded-lg bg-white border border-kokum/15 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* MOBILE FILTERS BOTTOM SHEET */}
      {filtersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter inquiries"
          className="md:hidden fixed inset-0 z-50 bg-ink/45 flex items-end"
          onClick={() => setFiltersOpen(false)}
        >
          <div
            className="w-full rounded-t-[24px] bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-kokum/10">
              <h2 className="font-display font-bold text-lg text-kokum">Filter Inquiries</h2>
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
                label="Status"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                surface="cream"
              >
                <option value="All">All Statuses</option>
                {(['New', 'Contacted', 'Confirmed', 'Cancelled', 'Spam'] as InquiryStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </SelectField>

              <SelectField
                label="Type"
                value={typeFilter}
                onChange={(val) => {
                  setTypeFilter(val);
                  setPage(1);
                }}
                surface="cream"
              >
                <option value="All">All Types</option>
                <option value="Booking Request">Booking Request</option>
                <option value="Enquiry">Enquiry</option>
              </SelectField>

              <SelectField
                label="Source"
                value={sourceFilter}
                onChange={(val) => {
                  setSourceFilter(val);
                  setPage(1);
                }}
                surface="cream"
              >
                <option value="All">All Sources</option>
                <option value="Home search bar">Home search bar</option>
                <option value="Book page">Book page</option>
                <option value="Room page">Room page</option>
                <option value="Contact page">Contact page</option>
              </SelectField>

              <SelectField
                label="Room"
                value={roomFilter}
                onChange={(val) => {
                  setRoomFilter(val);
                  setPage(1);
                }}
                surface="cream"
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
                  label="From"
                  value={dateFrom}
                  onChange={(val) => {
                    setDateFrom(val);
                    setPage(1);
                  }}
                  placeholder="Any date"
                  showLabelIcon={false}
                  allowClear
                />
                <DateField
                  label="To"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(val) => {
                    setDateTo(val);
                    setPage(1);
                  }}
                  placeholder="Any date"
                  showLabelIcon={false}
                  allowClear
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('All');
                  setTypeFilter('All');
                  setSourceFilter('All');
                  setRoomFilter('All');
                  setDateFrom('');
                  setDateTo('');
                  setPage(1);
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

      {/* DETAIL SHEET (Full-height bottom sheet on mobile, right drawer on desktop) */}
      {activeInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inquiry ${activeInquiry.InquiryID}`}
          className="fixed inset-0 z-50 bg-ink/45 flex items-end md:items-stretch md:justify-end"
          onClick={() => setActiveId(null)}
        >
          <div
            className="w-full md:max-w-lg bg-white rounded-t-[24px] md:rounded-none h-[92dvh] md:h-full overflow-y-auto p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-kokum/10">
              <div className="min-w-0">
                <div className="font-mono text-xs font-bold text-laterite">
                  {activeInquiry.InquiryID}
                </div>
                <h2 className="font-display font-extrabold text-xl text-kokum truncate">
                  {activeInquiry.Name}
                </h2>
                <p className="text-xs text-ink/65">
                  {activeInquiry.Type} via {activeInquiry.Source} ·{' '}
                  {activeInquiry.CreatedAt.replace('T', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveId(null)}
                aria-label="Close inquiry panel"
                className="w-11 h-11 rounded-full bg-cream flex items-center justify-center text-kokum shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Direct Call & WhatsApp */}
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`tel:+91${activeInquiry.Phone}`}
                className="min-h-[44px] rounded-full bg-laterite text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" /> Call {activeInquiry.Phone}
              </a>
              <a
                href={buildWhatsAppUrl(activeInquiry.Phone, waMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] rounded-full bg-palm text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> Send WhatsApp
              </a>
            </div>

            {/* Summary Block */}
            <div className="rounded-2xl bg-cream/75 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-ink/60">Status</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-bold ${STATUS_BADGE[activeInquiry.Status]}`}
                >
                  {activeInquiry.Status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink/60">Room</span>
                <span className="font-semibold text-kokum">
                  {activeInquiry.RoomInterest || 'Not specified'}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-ink/60">Dates</span>
                <span className="font-semibold text-kokum">
                  {activeInquiry.CheckIn && activeInquiry.CheckOut
                    ? `${activeInquiry.CheckIn} → ${activeInquiry.CheckOut}`
                    : 'Not specified'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink/60">Guests / Email</span>
                <span className="font-semibold text-kokum">
                  {activeInquiry.Guests || 1} {activeInquiry.Email ? `· ${activeInquiry.Email}` : ''}
                </span>
              </div>
              {activeInquiry.Message && (
                <div className="pt-2 border-t border-kokum/10 text-ink/85">
                  <strong>Guest message:</strong> {activeInquiry.Message}
                </div>
              )}
            </div>

            {/* One-Click Workflow Status + Convert to Booking */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-kokum">Actions</div>
              <button
                type="button"
                onClick={() => openConvertModal(activeInquiry)}
                className="w-full min-h-[44px] rounded-xl bg-palm text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer hover:bg-palm/90"
              >
                <CheckCircle2 className="w-4 h-4" /> Convert to Confirmed Booking
              </button>
              <div className="grid grid-cols-3 gap-2">
                {(['Contacted', 'Cancelled', 'Spam'] as InquiryStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => void updateStatus(activeInquiry, st)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                      st === 'Spam'
                        ? 'border-hibiscus/30 text-hibiscus bg-hibiscus/5 hover:bg-hibiscus/12'
                        : 'border-kokum/15 text-kokum bg-cream/60 hover:bg-sand'
                    }`}
                  >
                    {st === 'Spam' && <ShieldBan className="w-3.5 h-3.5 inline mr-1" />}
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Editable WhatsApp Reply Templates */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-kokum">WhatsApp Reply Template</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyTemplate('reply_available')}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-palm/12 text-palm cursor-pointer"
                  >
                    Available
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('reply_full')}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-laterite/12 text-laterite cursor-pointer"
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTemplate('reply_id')}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-sea/12 text-sea cursor-pointer"
                  >
                    ID Info
                  </button>
                </div>
              </div>
              <textarea
                rows={3}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="w-full rounded-xl border border-kokum/15 p-2.5 text-base md:text-xs bg-cream/40"
              />
            </div>

            {/* Internal Notes Timeline */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-kokum">Host Notes &amp; Timeline</div>
              {activeInquiry.Notes ? (
                <pre className="whitespace-pre-wrap font-sans text-xs bg-cream/60 rounded-xl p-3 text-ink/85 border border-kokum/10">
                  {activeInquiry.Notes}
                </pre>
              ) : (
                <p className="text-xs text-ink/55">No internal notes yet.</p>
              )}
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add internal note..."
                  aria-label="Add internal note"
                  className="flex-1 min-w-0 min-h-[52px] lg:min-h-[42px] rounded-[16px] lg:rounded-xl border border-kokum/15 px-3 text-[16px] lg:text-xs"
                />
                <button
                  type="submit"
                  disabled={savingNote || !noteInput.trim()}
                  className="min-h-[52px] lg:min-h-[42px] px-4 rounded-[16px] lg:rounded-xl bg-kokum text-white text-xs font-semibold disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  Save
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* CONVERT TO BOOKING MODAL (Bottom sheet on mobile) */}
      {convertOpen && activeInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Convert inquiry to confirmed booking"
          className="fixed inset-0 z-[60] bg-ink/55 flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={() => setConvertOpen(false)}
        >
          <form
            onSubmit={submitConvert}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[24px] md:rounded-[24px] bg-white p-5 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-kokum">
                Convert to Confirmed Booking
              </h3>
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                aria-label="Close modal"
                className="w-10 h-10 rounded-full bg-cream flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SelectField
              label="Room"
              value={convertRoomId}
              onChange={(val) => setConvertRoomId(val)}
              required
            >
              {rooms.map((r) => (
                <option key={r.RoomID} value={r.RoomID}>
                  Room {r.RoomNumber} — {r.Name} ({formatINR(r.OfferPrice)})
                </option>
              ))}
            </SelectField>

            <div className="date-pair-grid">
              <DateField
                label="Check-in"
                required
                value={convertCheckIn}
                onChange={(val) => {
                  setConvertCheckIn(val);
                  if (val && (!convertCheckOut || val >= convertCheckOut)) {
                    setConvertCheckOut(addDaysIso(val, 1));
                  }
                }}
              />
              <DateField
                label="Check-out"
                required
                min={convertCheckIn ? addDaysIso(convertCheckIn, 1) : undefined}
                value={convertCheckOut}
                onChange={(val) => setConvertCheckOut(val)}
              />
            </div>

            <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Guests
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  value={convertGuests}
                  onChange={(e) => setConvertGuests(Number(e.target.value) || 1)}
                  className="mt-1.5 w-full min-w-0 min-h-[52px] lg:min-h-[44px] rounded-[16px] lg:rounded-xl border border-kokum/15 px-3 text-[16px] lg:text-sm"
                />
              </label>
              <SelectField
                label="Payment Status"
                value={convertPayment}
                onChange={(val) => setConvertPayment(val as Booking['PaymentStatus'])}
              >
                <option value="Unpaid">Unpaid</option>
                <option value="Advance Paid">Advance Paid</option>
                <option value="Paid">Paid</option>
              </SelectField>
            </div>

            <div className="rounded-xl bg-cream p-3 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Nights</span>
                <strong>{convertNights}</strong>
              </div>
              <div className="flex justify-between">
                <span>Room + Taxes</span>
                <strong>
                  {formatINR(convertEst.roomTotal)} + {formatINR(convertEst.taxesTotal)}
                </strong>
              </div>
              <div className="flex justify-between text-sm font-bold text-laterite pt-1 border-t border-kokum/10">
                <span>Total</span>
                <span>{formatINR(convertEst.total)}</span>
              </div>
            </div>

            <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
              Booking Notes
              <input
                type="text"
                value={convertNotes}
                onChange={(e) => setConvertNotes(e.target.value)}
                className="mt-1.5 w-full min-w-0 min-h-[52px] lg:min-h-[42px] rounded-[16px] lg:rounded-xl border border-kokum/15 px-3 text-[16px] lg:text-xs"
              />
            </label>

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConvertOpen(false)}
                className="min-h-[46px] md:min-h-[42px] px-4 rounded-xl bg-sand text-kokum text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={converting || convertNights <= 0}
                className="min-h-[46px] md:min-h-[42px] px-5 rounded-xl bg-palm text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {converting ? 'Confirming...' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
