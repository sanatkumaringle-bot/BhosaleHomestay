import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { publicApi } from '../api/client';
import { OWNER_PHONE_DISPLAY, OWNER_WHATSAPP } from '../data/contact';
import { FALLBACK_ROOMS } from '../shared/fallbackRooms';
import type { PublicConfig, PublicSettings, Review, Room, UnavailableSlot } from '../shared/types';

const ROOMS_STORAGE_KEY = 'bhs_cached_rooms_v1';
const CLIENT_ROOMS_TIMEOUT_MS = 8_000;
const BACKGROUND_RETRY_DELAYS_MS = [15_000, 30_000, 60_000, 120_000];

interface PublicDataState {
  rooms: Room[];
  settings: PublicSettings;
  reviews: Review[];
  unavailable: UnavailableSlot[];
  config: PublicConfig;
  loading: boolean;
  roomsLoading: boolean;
  refresh: () => Promise<void>;
}

const INITIAL_SETTINGS: PublicSettings = {
  phone: OWNER_PHONE_DISPLAY,
  whatsapp: OWNER_WHATSAPP,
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

  const [settings, setSettings] = useState<PublicSettings>(INITIAL_SETTINGS);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [unavailable, setUnavailable] = useState<UnavailableSlot[]>([]);
  const [config, setConfig] = useState<PublicConfig>({ turnstileSiteKey: null, demoMode: false });
  const [loading, setLoading] = useState<boolean>(initialCachedRooms.current.length === 0);

  const roomsAbortRef = useRef<AbortController | null>(null);
  const bgRetryTimerRef = useRef<number | null>(null);
  const bgRetryAttemptRef = useRef<number>(0);
  const needsBgRetryRef = useRef<boolean>(false);

  const clearBgRetryTimer = useCallback(() => {
    if (bgRetryTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(bgRetryTimerRef.current);
      bgRetryTimerRef.current = null;
    }
  }, []);

  // Independent fast rooms loader with strict 8-second cap, silent standard rooms, and quiet background retries
  const loadRooms = useCallback(
    async (silent = false) => {
      roomsAbortRef.current?.abort();
      const controller = new AbortController();
      roomsAbortRef.current = controller;

      const timer = window.setTimeout(() => {
        controller.abort();
      }, CLIENT_ROOMS_TIMEOUT_MS);

      const scheduleQuietRetry = () => {
        needsBgRetryRef.current = true;
        clearBgRetryTimer();
        if (typeof window === 'undefined') return;
        const idx = Math.min(bgRetryAttemptRef.current, BACKGROUND_RETRY_DELAYS_MS.length - 1);
        const delay = BACKGROUND_RETRY_DELAYS_MS[idx];
        bgRetryAttemptRef.current += 1;
        bgRetryTimerRef.current = window.setTimeout(() => {
          bgRetryTimerRef.current = null;
          void loadRooms(true);
        }, delay);
      };

      try {
        const roomsRes = await publicApi.getRooms(controller.signal);
        window.clearTimeout(timer);

        const list = Array.isArray(roomsRes.data) ? roomsRes.data : [];
        if (list.length > 0 && !roomsRes.stale) {
          setRooms(list);
          saveCachedRooms(list);
          needsBgRetryRef.current = false;
          bgRetryAttemptRef.current = 0;
          clearBgRetryTimer();
        } else {
          // Silently use built-in standard rooms and keep retrying quietly in the background
          setRooms(list.length > 0 ? list : FALLBACK_ROOMS);
          scheduleQuietRetry();
        }
      } catch {
        window.clearTimeout(timer);
        if (controller.signal.aborted && roomsAbortRef.current !== controller) {
          return; // Superseded by a newer call
        }
        // Timeout or network failure: silently show standard rooms and retry in the background
        setRooms((prev) => (prev.length > 0 ? prev : FALLBACK_ROOMS));
        scheduleQuietRetry();
      } finally {
        if (roomsAbortRef.current === controller) {
          setRoomsLoading(false);
          setLoading(false);
        }
      }
    },
    [clearBgRetryTimer],
  );

  const loadAuxData = useCallback(async () => {
    const [settingsRes, reviewsRes, unavailRes, cfgRes] = await Promise.allSettled([
      publicApi.getSettings(),
      publicApi.getReviews(),
      publicApi.getUnavailable(),
      publicApi.getConfig(),
    ]);

    if (settingsRes.status === 'fulfilled' && settingsRes.value.data) {
      const incoming = settingsRes.value.data;
      setSettings({
        ...incoming,
        phone: incoming.phone?.trim() || OWNER_PHONE_DISPLAY,
        whatsapp: incoming.whatsapp?.trim() || OWNER_WHATSAPP,
      });
    }
    if (reviewsRes.status === 'fulfilled' && reviewsRes.value.data) {
      setReviews(reviewsRes.value.data);
    }
    if (unavailRes.status === 'fulfilled' && unavailRes.value.data) {
      setUnavailable(unavailRes.value.data);
    }
    if (cfgRes.status === 'fulfilled' && cfgRes.value.data) {
      setConfig(cfgRes.value.data);
    }
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadRooms(false), loadAuxData()]);
  }, [loadRooms, loadAuxData]);

  useEffect(() => {
    void loadAll();
    const handleOnline = () => {
      if (needsBgRetryRef.current) {
        bgRetryAttemptRef.current = 0;
        void loadRooms(true);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      clearBgRetryTimer();
      roomsAbortRef.current?.abort();
    };
  }, [loadAll, loadRooms, clearBgRetryTimer]);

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
        refresh: loadAll,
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
