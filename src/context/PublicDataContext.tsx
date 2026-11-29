import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { publicApi } from '../api/client';
import { FALLBACK_ROOMS } from '../shared/fallbackRooms';
import type { PublicConfig, PublicSettings, Review, Room, UnavailableSlot } from '../shared/types';

const ROOMS_STORAGE_KEY = 'bhs_cached_rooms_v1';
const CLIENT_ROOMS_TIMEOUT_MS = 8_000;

interface PublicDataState {
  rooms: Room[];
  settings: PublicSettings;
  reviews: Review[];
  unavailable: UnavailableSlot[];
  config: PublicConfig;
  loading: boolean;
  roomsLoading: boolean;
  usingFallbackRooms: boolean;
  staleNotice: string | null;
  refresh: () => Promise<void>;
  retryRooms: () => Promise<void>;
}

const INITIAL_SETTINGS: PublicSettings = {
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  checkin_time: '12:00 PM',
  checkout_time: '10:00 AM',
  about: '',
  cancellation_policy:
    'Bookings are non-refundable and cannot be cancelled free of charge once confirmed.',
  rating: '4.2',
  rating_count: '23',
  show_menu: false,
};

function readCachedRooms(): Room[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every(
        (r) =>
          r &&
          typeof r === 'object' &&
          typeof r.RoomID === 'string' &&
          typeof r.Name === 'string' &&
          typeof r.OfferPrice === 'number',
      )
    ) {
      return parsed as Room[];
    }
  } catch {
    // Ignore storage read errors in private mode
  }
  return [];
}

function saveCachedRooms(rooms: Room[]): void {
  if (typeof window === 'undefined' || rooms.length === 0) return;
  try {
    window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // Ignore storage quota errors
  }
}

const PublicDataContext = createContext<PublicDataState | null>(null);

export function PublicDataProvider({ children }: { children: React.ReactNode }) {
  const initialCachedRooms = useRef<Room[]>(readCachedRooms());
  const [rooms, setRooms] = useState<Room[]>(initialCachedRooms.current);
  const [roomsLoading, setRoomsLoading] = useState<boolean>(initialCachedRooms.current.length === 0);
  const [usingFallbackRooms, setUsingFallbackRooms] = useState<boolean>(false);

  const [settings, setSettings] = useState<PublicSettings>(INITIAL_SETTINGS);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [unavailable, setUnavailable] = useState<UnavailableSlot[]>([]);
  const [config, setConfig] = useState<PublicConfig>({ turnstileSiteKey: null, demoMode: false });
  const [loading, setLoading] = useState<boolean>(initialCachedRooms.current.length === 0);
  const [staleNotice, setStaleNotice] = useState<string | null>(null);

  const roomsAbortRef = useRef<AbortController | null>(null);

  // Independent fast rooms loader with strict 8-second cap and automatic fallback
  const loadRooms = useCallback(async (isRetry = false) => {
    roomsAbortRef.current?.abort();
    const controller = new AbortController();
    roomsAbortRef.current = controller;

    if (isRetry) {
      setRoomsLoading(true);
    }

    const timer = window.setTimeout(() => {
      controller.abort();
    }, CLIENT_ROOMS_TIMEOUT_MS);

    try {
      const roomsRes = await publicApi.getRooms(controller.signal);
      window.clearTimeout(timer);

      const list = Array.isArray(roomsRes.data) ? roomsRes.data : [];
      if (list.length > 0 && !roomsRes.stale) {
        setRooms(list);
        setUsingFallbackRooms(false);
        saveCachedRooms(list);
      } else {
        // Server returned fallback/stale or an empty list
        setRooms(list.length > 0 ? list : FALLBACK_ROOMS);
        setUsingFallbackRooms(true);
      }
    } catch {
      window.clearTimeout(timer);
      if (controller.signal.aborted && roomsAbortRef.current !== controller) {
        return; // Superseded by a newer retry call
      }
      // Timeout or network failure: never stay stuck — use built-in standard rooms
      setRooms(FALLBACK_ROOMS);
      setUsingFallbackRooms(true);
    } finally {
      if (roomsAbortRef.current === controller) {
        setRoomsLoading(false);
        setLoading(false);
      }
    }
  }, []);

  const loadAuxData = useCallback(async () => {
    const [settingsRes, reviewsRes, unavailRes, cfgRes] = await Promise.allSettled([
      publicApi.getSettings(),
      publicApi.getReviews(),
      publicApi.getUnavailable(),
      publicApi.getConfig(),
    ]);

    let notice: string | null = null;
    if (settingsRes.status === 'fulfilled') {
      if (settingsRes.value.data) setSettings(settingsRes.value.data);
      if (settingsRes.value.notice) notice = settingsRes.value.notice;
    }
    if (reviewsRes.status === 'fulfilled') {
      if (reviewsRes.value.data) setReviews(reviewsRes.value.data);
      if (!notice && reviewsRes.value.notice) notice = reviewsRes.value.notice;
    }
    if (unavailRes.status === 'fulfilled') {
      if (unavailRes.value.data) setUnavailable(unavailRes.value.data);
      if (!notice && unavailRes.value.notice) notice = unavailRes.value.notice;
    }
    if (cfgRes.status === 'fulfilled' && cfgRes.value.data) {
      setConfig(cfgRes.value.data);
    }

    setStaleNotice(notice);
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadRooms(false), loadAuxData()]);
  }, [loadRooms, loadAuxData]);

  const retryRooms = useCallback(async () => {
    await loadRooms(true);
  }, [loadRooms]);

  useEffect(() => {
    void loadAll();
    return () => {
      roomsAbortRef.current?.abort();
    };
  }, [loadAll]);

  return (
    <PublicDataContext.Provider
      value={{
        rooms,
        settings,
        reviews,
        unavailable,
        config,
        loading,
        roomsLoading,
        usingFallbackRooms,
        staleNotice,
        refresh: loadAll,
        retryRooms,
      }}
    >
      {children}
    </PublicDataContext.Provider>
  );
}

export function usePublicData(): PublicDataState {
  const ctx = useContext(PublicDataContext);
  if (!ctx) {
    throw new Error('usePublicData must be used within PublicDataProvider');
  }
  return ctx;
}
