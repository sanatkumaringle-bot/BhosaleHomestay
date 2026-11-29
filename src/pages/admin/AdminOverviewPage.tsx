import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  IndianRupee,
  Inbox,
  MessageCircle,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { adminApi } from '../../api/client';
import type { AdminOverviewData } from '../../shared/types';
import { buildWhatsAppUrl, formatINR } from '../../shared/validation';
import { useAdmin } from './AdminContext';

export function AdminOverviewPage() {
  const { handleAuthError } = useAdmin();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await adminApi.getOverview();
        if (res.data) {
          setData(res.data);
          setError(null);
        }
      } catch (err) {
        if (!handleAuthError(err)) {
          setError('Could not reach the Sheet. Showing last loaded data.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handleAuthError],
  );

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(true), 60_000);
    return () => window.clearInterval(id);
  }, [load]);

  const maxDayCount = Math.max(
    1,
    ...(data?.inquiriesLast30Days.map((d) => d.count) ?? [1]),
  );

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Overview</h1>
          <p className="text-xs text-ink/65 tabular-nums">
            {data?.lastUpdated ? `Last updated: ${data.lastUpdated.replace('T', ' ')} IST` : 'Loading Sheet metrics...'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={refreshing}
          className="min-h-[44px] lg:min-h-[42px] px-4 rounded-xl bg-white border border-kokum/15 text-xs font-semibold text-kokum inline-flex items-center gap-2 hover:bg-sand/50 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-hibiscus/10 border border-hibiscus/25 px-4 py-3 text-sm text-hibiscus font-medium"
        >
          {error}
        </div>
      )}

      {/* 5 Stat Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white/70 animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <Link
              to="/admin/inquiries?status=New"
              className="rounded-2xl glass-admin p-3.5 sm:p-4 hover:-translate-y-0.5 transition-transform"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/65">New Inquiries</span>
                <Inbox className="w-4 h-4 text-mango" />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-display font-extrabold text-3xl text-kokum tabular-nums">
                  {data.stats.newInquiries}
                </span>
                {data.stats.newInquiries > 0 && (
                  <span className="rounded-full bg-mango text-ink text-[11px] font-bold px-2 py-0.5 animate-pulse">
                    Action
                  </span>
                )}
              </div>
            </Link>

            <div className="rounded-2xl glass-admin p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/65">Today’s Check-ins</span>
                <ArrowDownLeft className="w-4 h-4 text-palm" />
              </div>
              <div className="mt-2 font-display font-extrabold text-3xl text-palm tabular-nums">
                {data.stats.todaysCheckIns}
              </div>
            </div>

            <div className="rounded-2xl glass-admin p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/65">Today’s Check-outs</span>
                <ArrowUpRight className="w-4 h-4 text-sea" />
              </div>
              <div className="mt-2 font-display font-extrabold text-3xl text-sea tabular-nums">
                {data.stats.todaysCheckOuts}
              </div>
            </div>

            <Link
              to="/admin/bookings"
              className="rounded-2xl glass-admin p-4 hover:-translate-y-0.5 transition-transform"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/65">Pending Bookings</span>
                <Clock className="w-4 h-4 text-laterite" />
              </div>
              <div className="mt-2 font-display font-extrabold text-3xl text-laterite tabular-nums">
                {data.stats.pendingBookings}
              </div>
            </Link>

            <div className="col-span-2 lg:col-span-1 rounded-2xl glass-admin p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink/65">This Month’s Revenue</span>
                <IndianRupee className="w-4 h-4 text-palm" />
              </div>
              <div className="mt-2 font-display font-extrabold text-2xl sm:text-3xl text-kokum tabular-nums">
                {formatINR(data.stats.monthRevenue)}
              </div>
            </div>
          </div>

          {/* Needs Attention (>2 hours New, oldest first) */}
          <section className="rounded-2xl bg-white border border-hibiscus/25 p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display font-bold text-base text-kokum flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-hibiscus" />
                  Needs Attention (Waiting &gt; 2 hours)
                </h2>
                <p className="text-xs text-ink/65">Oldest unacknowledged inquiries first.</p>
              </div>
              <Link
                to="/admin/inquiries"
                className="text-xs font-semibold text-sea hover:underline"
              >
                Open all inquiries
              </Link>
            </div>

            {data.needsAttention.length === 0 ? (
              <p className="text-sm text-palm font-medium bg-palm/8 rounded-xl px-4 py-3">
                All caught up — no New inquiries waiting over 2 hours.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {data.needsAttention.map((inq) => (
                  <div
                    key={inq.InquiryID}
                    className="rounded-xl bg-cream/65 border border-kokum/10 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-ink/65">
                        <span className="font-mono font-semibold text-laterite">
                          {inq.InquiryID}
                        </span>
                        <span className="tabular-nums">{inq.CreatedAt.replace('T', ' ')}</span>
                      </div>
                      <div className="mt-1 font-display font-bold text-kokum">{inq.Name}</div>
                      <div className="text-xs text-ink/75 mt-0.5">
                        {inq.RoomInterest || 'General'} ·{' '}
                        {inq.CheckIn && inq.CheckOut ? `${inq.CheckIn} → ${inq.CheckOut}` : inq.Type}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                      <a
                        href={`tel:+91${inq.Phone}`}
                        className="min-h-[44px] lg:min-h-[40px] px-3 sm:px-3.5 rounded-full bg-laterite text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 truncate"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Call</span>
                      </a>
                      <a
                        href={buildWhatsAppUrl(
                          inq.Phone,
                          `Namaste ${inq.Name}! Replying from Bhosale Holiday and Stay regarding your request (${inq.InquiryID}).`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] lg:min-h-[40px] px-3 sm:px-3.5 rounded-full bg-palm text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" /> WhatsApp
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 30-Day Inquiries Chart + Room Occupancy */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-2xl bg-white border border-kokum/10 p-5">
              <h2 className="font-display font-bold text-base text-kokum mb-1">
                Inquiries (Last 30 Days)
              </h2>
              <p className="text-xs text-ink/60 mb-4">Daily inquiries and booking requests.</p>

              <div className="h-44 flex items-end gap-1 pt-4 border-b border-kokum/10">
                {data.inquiriesLast30Days.map((pt) => {
                  const pct = Math.round((pt.count / maxDayCount) * 100);
                  return (
                    <div
                      key={pt.date}
                      title={`${pt.date}: ${pt.count}`}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                    >
                      <div
                        style={{ height: `${Math.max(pt.count > 0 ? 10 : 3, pct)}%` }}
                        className={`w-full rounded-t-md transition-colors ${
                          pt.count > 0 ? 'bg-laterite group-hover:bg-kokum' : 'bg-sand'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-ink/55 tabular-nums">
                <span>{data.inquiriesLast30Days[0]?.date}</span>
                <span>{data.inquiriesLast30Days[data.inquiriesLast30Days.length - 1]?.date}</span>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl bg-white border border-kokum/10 p-5">
              <h2 className="font-display font-bold text-base text-kokum mb-1">
                This Month’s Room Occupancy
              </h2>
              <p className="text-xs text-ink/60 mb-4">Confirmed &amp; completed stay nights.</p>

              <div className="space-y-4">
                {data.roomOccupancy.map((item) => (
                  <div key={item.roomId}>
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                      <span className="text-kokum">
                        Room {item.roomNumber} · {item.name}
                      </span>
                      <span className="text-ink/70 tabular-nums">
                        {item.bookedDaysThisMonth}/{item.totalDaysThisMonth} nights ({item.occupancyPct}%)
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-sand overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, item.occupancyPct)}%` }}
                        className="h-full rounded-full bg-palm transition-all"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
