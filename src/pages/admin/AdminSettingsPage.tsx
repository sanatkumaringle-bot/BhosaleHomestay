import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { adminApi } from '../../api/client';
import type { AuditLogEntry, SettingsRow } from '../../shared/types';
import { useAdmin } from './AdminContext';

const KNOWN_KEYS = [
  { key: 'phone', label: 'Phone Number' },
  { key: 'whatsapp', label: 'WhatsApp Number (digits with 91)' },
  { key: 'email', label: 'Public Email' },
  { key: 'address', label: 'Property Address' },
  { key: 'checkin_time', label: 'Check-in Time' },
  { key: 'checkout_time', label: 'Check-out Time' },
  { key: 'about', label: 'About Text' },
  { key: 'cancellation_policy', label: 'Cancellation Policy' },
  { key: 'rating', label: 'Guest Rating (e.g. 4.2)' },
  { key: 'rating_count', label: 'Ratings Count (e.g. 23)' },
  { key: 'show_menu', label: 'Show Food Menu (TRUE or FALSE)' },
  { key: 'reply_available', label: 'WhatsApp Template: Room Available' },
  { key: 'reply_full', label: 'WhatsApp Template: Dates Full' },
  { key: 'reply_id', label: 'WhatsApp Template: ID Reminder' },
];

type Tab = 'settings' | 'audit';

export function AdminSettingsPage() {
  const { toast, handleAuthError } = useAdmin();

  const [tab, setTab] = useState<Tab>('settings');
  const [settingsRows, setSettingsRows] = useState<SettingsRow[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [audit, setAudit] = useState<AuditLogEntry[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [setRes, aRes] = await Promise.all([adminApi.getSettings(), adminApi.getAuditLog()]);
      if (setRes.data) {
        setSettingsRows(setRes.data);
        const map: Record<string, string> = {};
        setRes.data.forEach((r) => {
          map[r.Key] = r.Value;
        });
        setValues(map);
      }
      if (aRes.data) setAudit(aRes.data);
    } catch (err) {
      if (!handleAuthError(err)) {
        toast('Could not load settings from Sheet.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const existingKeySet = useMemo(() => new Set(settingsRows.map((r) => r.Key)), [settingsRows]);

  const saveSettingKey = async (key: string) => {
    const val = values[key] ?? '';
    try {
      if (existingKeySet.has(key)) {
        await adminApi.updateSetting(key, val);
      } else {
        await adminApi.createSetting(key, val);
      }
      toast(`Saved "${key}". Public website updated immediately.`, 'success');
      void loadAll();
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Save failed.', 'error');
      }
    }
  };

  const filteredAudit = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return audit;
    return audit.filter((a) =>
      `${a.User} ${a.Action} ${a.RecordID} ${a.Details}`.toLowerCase().includes(q),
    );
  }, [audit, auditQuery]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display font-extrabold text-2xl text-kokum">
          Settings &amp; Governance
        </h1>
        <p className="text-xs text-ink/65">
          Manage property settings, WhatsApp templates, and audit history.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`min-h-[44px] md:min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
            tab === 'settings' ? 'bg-kokum text-white' : 'bg-white border border-kokum/15 text-kokum'
          }`}
        >
          Site Settings &amp; Templates
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`min-h-[44px] md:min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer ${
            tab === 'audit' ? 'bg-kokum text-white' : 'bg-white border border-kokum/15 text-kokum'
          }`}
        >
          Audit Log ({audit.length})
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-white animate-pulse" />
      ) : tab === 'settings' ? (
        <div className="rounded-2xl bg-white border border-kokum/10 divide-y divide-kokum/10">
          {KNOWN_KEYS.map(({ key, label }) => {
            const isLong =
              key === 'about' || key === 'cancellation_policy' || key.startsWith('reply_');
            return (
              <div
                key={key}
                className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-start"
              >
                <div className="md:col-span-4 min-w-0">
                  <div className="font-semibold text-sm text-kokum">{label}</div>
                  <div className="font-mono text-[11px] text-ink/50">{key}</div>
                </div>
                <div className="md:col-span-6 min-w-0">
                  {isLong ? (
                    <textarea
                      rows={3}
                      value={values[key] ?? ''}
                      onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                      className="w-full min-w-0 max-w-full rounded-[16px] md:rounded-xl border border-kokum/15 p-3 text-[16px] md:text-sm"
                    />
                  ) : (
                    <input
                      type="text"
                      value={values[key] ?? ''}
                      onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                      className="w-full min-w-0 max-w-full min-h-[48px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
                    />
                  )}
                </div>
                <div className="md:col-span-2 flex md:justify-end">
                  <button
                    type="button"
                    onClick={() => void saveSettingKey(key)}
                    className="w-full md:w-auto min-h-[48px] md:min-h-[40px] px-4 rounded-xl bg-laterite text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <input
            type="search"
            value={auditQuery}
            onChange={(e) => setAuditQuery(e.target.value)}
            placeholder="Filter audit log by user, action, or record ID..."
            className="w-full min-w-0 max-w-md min-h-[48px] md:min-h-[42px] rounded-[16px] md:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] md:text-sm"
          />

          {/* Mobile Stacked Audit Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredAudit.map((entry, idx) => (
              <div
                key={`${entry.Time}-${idx}`}
                className="rounded-2xl bg-white border border-kokum/10 p-4 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-laterite truncate">{entry.Action}</span>
                  <span className="tabular-nums text-[11px] text-ink/60 shrink-0">
                    {String(entry.Time || '').replace('T', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-kokum">
                  <span className="font-semibold">{entry.User}</span>
                  {entry.RecordID && (
                    <span className="font-mono text-[11px] text-ink/70">{entry.RecordID}</span>
                  )}
                </div>
                {entry.Details && <p className="text-ink/80 leading-relaxed">{entry.Details}</p>}
              </div>
            ))}
          </div>

          {/* Desktop Audit Table */}
          <div className="hidden md:block rounded-2xl bg-white border border-kokum/10 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-kokum/10 bg-cream/60 font-semibold text-kokum">
                  <th className="p-3">Time (IST)</th>
                  <th className="p-3">User</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Record</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kokum/8">
                {filteredAudit.map((entry, idx) => (
                  <tr key={`${entry.Time}-${idx}`}>
                    <td className="p-3 tabular-nums whitespace-nowrap">
                      {String(entry.Time || '').replace('T', ' ')}
                    </td>
                    <td className="p-3 font-medium text-kokum">{entry.User}</td>
                    <td className="p-3 font-mono text-laterite">{entry.Action}</td>
                    <td className="p-3 font-mono">{entry.RecordID}</td>
                    <td className="p-3 text-ink/80">{entry.Details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
