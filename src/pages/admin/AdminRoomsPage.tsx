import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { adminApi } from '../../api/client';
import { SITE_IMAGES } from '../../data/images';
import type { Room } from '../../shared/types';
import { ALLOWED_AMENITIES, formatINR, parseImageUrls } from '../../shared/validation';
import { AmenityItem } from '../../components/public/AmenityBadge';
import { SafeImage } from '../../components/public/SafeImage';
import { SelectField } from '../../components/ui/FormFields';
import { useAdmin } from './AdminContext';

interface RoomDraft {
  isNew: boolean;
  RoomID: string;
  RoomNumber: string;
  Name: string;
  Type: 'AC' | 'Non-AC';
  Beds: string;
  MaxGuests: string;
  ListedPrice: number;
  OfferPrice: number;
  Taxes: number;
  Amenities: string[];
  Description: string;
  ImageURLs: string;
  Active: boolean;
  SortOrder: number;
}

function toDraft(r: Room): RoomDraft {
  return {
    isNew: false,
    RoomID: r.RoomID,
    RoomNumber: r.RoomNumber,
    Name: r.Name,
    Type: r.Type === 'AC' ? 'AC' : 'Non-AC',
    Beds: r.Beds,
    MaxGuests: r.MaxGuests ? String(r.MaxGuests) : '',
    ListedPrice: r.ListedPrice,
    OfferPrice: r.OfferPrice,
    Taxes: r.Taxes,
    Amenities: [...r.Amenities],
    Description: r.Description,
    ImageURLs: r.ImageURLs.join(', '),
    Active: r.Active,
    SortOrder: r.SortOrder,
  };
}

export function AdminRoomsPage() {
  const { toast, handleAuthError } = useAdmin();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [draft, setDraft] = useState<RoomDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadRooms = useCallback(async () => {
    try {
      const res = await adminApi.getRooms();
      if (res.data) {
        setRooms(res.data);
        if (res.data.length > 0) {
          setDraft((prev) => {
            if (!prev || prev.isNew) return toDraft(res.data![0]);
            const updated = res.data!.find((r) => r.RoomID === prev.RoomID);
            return updated ? toDraft(updated) : toDraft(res.data![0]);
          });
        }
      }
    } catch (err) {
      if (!handleAuthError(err)) {
        toast('Could not load rooms from Sheet.', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [handleAuthError, toast]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const toggleAmenity = (amenity: string) => {
    if (!draft) return;
    const exists = draft.Amenities.includes(amenity);
    setDraft({
      ...draft,
      Amenities: exists
        ? draft.Amenities.filter((a) => a !== amenity)
        : [...draft.Amenities, amenity],
    });
  };

  const startNewRoom = () => {
    setDraft({
      isNew: true,
      RoomID: '',
      RoomNumber: '',
      Name: '',
      Type: 'AC',
      Beds: '',
      MaxGuests: '',
      ListedPrice: 2500,
      OfferPrice: 2000,
      Taxes: 240,
      Amenities: ['Parking', 'Balcony', 'Hot and cold water', 'Power backup', 'Safe', 'Towels'],
      Description: '',
      ImageURLs: SITE_IMAGES.roomFallback.src,
      Active: true,
      SortOrder: rooms.length + 1,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const payload = {
        RoomID: draft.RoomID.trim() || `R${draft.RoomNumber.trim()}`,
        RoomNumber: draft.RoomNumber.trim(),
        Name: draft.Name.trim(),
        Type: draft.Type,
        Beds: draft.Beds.trim(),
        MaxGuests: draft.MaxGuests.trim() ? Number(draft.MaxGuests) : '',
        ListedPrice: Number(draft.ListedPrice) || 0,
        OfferPrice: Number(draft.OfferPrice) || 0,
        Taxes: Number(draft.Taxes) || 0,
        Amenities: draft.Amenities,
        Description: draft.Description.trim(),
        ImageURLs: draft.ImageURLs.trim(),
        Active: draft.Active,
        SortOrder: Number(draft.SortOrder) || 1,
      };

      if (draft.isNew) {
        await adminApi.createRoom(payload);
        toast('Room added! Changes appear on the website immediately.', 'success');
      } else {
        await adminApi.updateRoom(draft.RoomID, payload);
        toast('Room updated! Changes appear on the website immediately.', 'success');
      }
      void loadRooms();
    } catch (err) {
      if (!handleAuthError(err)) {
        toast(err instanceof Error ? err.message : 'Could not save room.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const previewUrls = draft ? parseImageUrls(draft.ImageURLs) : [];
  const previewCover = previewUrls[0] || SITE_IMAGES.roomFallback.src;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl text-kokum">Rooms &amp; Prices</h1>
          <p className="text-xs text-palm font-medium">
            Changes appear on the website immediately (public cache clears automatically).
          </p>
        </div>

        <button
          type="button"
          onClick={startNewRoom}
          className="min-h-[44px] md:min-h-[42px] px-4 rounded-xl bg-kokum text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Room Type
        </button>
      </div>

      {/* Room Selector Pills (single horizontal scroll row on mobile) */}
      <div className="flex flex-nowrap md:flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {rooms.map((r) => (
          <button
            key={r.RoomID}
            type="button"
            onClick={() => setDraft(toDraft(r))}
            className={`shrink-0 whitespace-nowrap min-h-[44px] md:min-h-[40px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              draft && !draft.isNew && draft.RoomID === r.RoomID
                ? 'bg-laterite text-white shadow-sm'
                : 'bg-white border border-kokum/15 text-kokum hover:bg-sand/60'
            }`}
          >
            Room {r.RoomNumber} · {r.Name}
          </button>
        ))}
      </div>

      {loading || !draft ? (
        <div className="h-72 rounded-2xl bg-white animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Editor */}
          <form
            onSubmit={handleSave}
            className="lg:col-span-7 rounded-[24px] bg-white border border-kokum/10 p-5 sm:p-6 space-y-4 shadow-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Room Number
                <input
                  type="text"
                  required
                  value={draft.RoomNumber}
                  onChange={(e) => setDraft({ ...draft, RoomNumber: e.target.value })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
                />
              </label>
              <label className="block min-w-0 sm:col-span-2 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Public Room Name
                <input
                  type="text"
                  required
                  value={draft.Name}
                  onChange={(e) => setDraft({ ...draft, Name: e.target.value })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
              <SelectField
                label="Type"
                value={draft.Type}
                onChange={(val) => setDraft({ ...draft, Type: val === 'AC' ? 'AC' : 'Non-AC' })}
                surface="white"
              >
                <option value="Non-AC">Non-AC</option>
                <option value="AC">AC</option>
              </SelectField>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Beds Info
                <input
                  type="text"
                  value={draft.Beds}
                  onChange={(e) => setDraft({ ...draft, Beds: e.target.value })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm"
                />
              </label>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Max Guests (optional)
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  value={draft.MaxGuests}
                  onChange={(e) => setDraft({ ...draft, MaxGuests: e.target.value })}
                  placeholder="Leave blank to omit"
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums"
                />
              </label>
            </div>

            {/* Pricing */}
            <div className="rounded-2xl bg-cream/70 p-4 grid grid-cols-1 sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Listed Price (₹)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.ListedPrice}
                  onChange={(e) =>
                    setDraft({ ...draft, ListedPrice: Number(e.target.value) || 0 })
                  }
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Offer Price (₹)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.OfferPrice}
                  onChange={(e) =>
                    setDraft({ ...draft, OfferPrice: Number(e.target.value) || 0 })
                  }
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums font-bold text-laterite"
                />
              </label>
              <label className="block min-w-0 text-[13px] lg:text-xs font-bold lg:font-semibold text-kokum">
                Taxes &amp; Fees (₹)
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={draft.Taxes}
                  onChange={(e) => setDraft({ ...draft, Taxes: Number(e.target.value) || 0 })}
                  className="mt-1.5 w-full min-w-0 max-w-full min-h-[52px] md:min-h-[42px] rounded-[16px] md:rounded-xl bg-white border border-kokum/15 px-3.5 text-[16px] md:text-sm tabular-nums"
                />
              </label>
            </div>

            {/* Strictly Authorized Amenities Only */}
            <div>
              <div className="text-xs font-semibold text-kokum mb-1">Authorized Amenities</div>
              <p className="text-[11px] text-ink/60 mb-2">
                Only approved property amenities may be toggled (Wi-Fi, housekeeping, and fire
                extinguishers are excluded).
              </p>
              <div className="flex flex-wrap gap-2">
                {ALLOWED_AMENITIES.map((am) => {
                  const active = draft.Amenities.includes(am);
                  return (
                    <button
                      key={am}
                      type="button"
                      onClick={() => toggleAmenity(am)}
                      aria-pressed={active}
                      className={`min-h-[44px] md:min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-palm text-white border-palm'
                          : 'bg-cream/50 text-ink/75 border-kokum/15'
                      }`}
                    >
                      {am}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block text-xs font-semibold text-kokum">
              Short Description (max 25 words recommended)
              <textarea
                rows={2}
                value={draft.Description}
                onChange={(e) => setDraft({ ...draft, Description: e.target.value })}
                className="mt-1 w-full rounded-xl border border-kokum/15 p-3 text-base md:text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-kokum">
              Image URLs (comma-separated)
              <textarea
                rows={2}
                value={draft.ImageURLs}
                onChange={(e) => setDraft({ ...draft, ImageURLs: e.target.value })}
                className="mt-1 w-full rounded-xl border border-kokum/15 p-2.5 text-base md:text-xs font-mono"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-kokum/10">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-kokum min-h-[40px]">
                <input
                  type="checkbox"
                  checked={draft.Active}
                  onChange={(e) => setDraft({ ...draft, Active: e.target.checked })}
                  className="w-4 h-4 accent-laterite"
                />
                <span>Active &amp; visible on website</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-kokum">
                <span>Sort Order</span>
                <input
                  type="number"
                  min={1}
                  value={draft.SortOrder}
                  onChange={(e) => setDraft({ ...draft, SortOrder: Number(e.target.value) || 1 })}
                  className="w-20 min-h-[44px] md:min-h-[38px] rounded-xl border border-kokum/15 px-2.5 text-base md:text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto min-h-[48px] md:min-h-[46px] px-6 rounded-full bg-laterite hover:bg-laterite/90 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save & Publish to Sheet'}</span>
              </button>
            </div>
          </form>

          {/* Live Public Card Mirror Preview */}
          <aside className="lg:col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-laterite uppercase tracking-wider">
              Live Public Card Preview
            </div>
            <div className="rounded-[24px] bg-white border border-kokum/10 overflow-hidden shadow-md">
              <div className="relative h-48">
                <SafeImage
                  src={previewCover}
                  alt={draft.Name || 'Room preview'}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 rounded-full bg-kokum/85 text-white text-xs font-bold px-3 py-1">
                  Room {draft.RoomNumber || '---'} · {draft.Type}
                </span>
              </div>
              <div className="p-5 space-y-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-kokum">
                    {draft.Name || 'Room Name'}
                  </h2>
                  <p className="text-xs text-ink/70 mt-0.5">{draft.Beds || 'Bed setup'}</p>
                  <p className="text-sm text-ink/80 mt-2">{draft.Description}</p>
                </div>

                <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 pt-2 border-t border-kokum/10">
                  {draft.Amenities.map((am) => (
                    <AmenityItem key={am} amenity={am} compact />
                  ))}
                </div>

                <div className="pt-3 border-t border-kokum/10 flex items-baseline justify-between">
                  <div>
                    {draft.ListedPrice > draft.OfferPrice && (
                      <span className="text-xs text-ink/45 line-through mr-1.5 tabular-nums">
                        {formatINR(draft.ListedPrice)}
                      </span>
                    )}
                    <span className="font-display font-extrabold text-2xl text-laterite tabular-nums">
                      {formatINR(draft.OfferPrice)}
                    </span>
                    <span className="text-xs text-ink/60"> / night</span>
                    <div className="text-[11px] text-ink/65 tabular-nums">
                      + {formatINR(draft.Taxes)} taxes &amp; fees
                    </div>
                  </div>
                  <span className="rounded-full bg-laterite text-white px-4 py-2 text-xs font-semibold">
                    Book this room
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
