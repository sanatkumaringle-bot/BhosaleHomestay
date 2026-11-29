import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { adminApi, ApiClientError } from '../../api/client';
import type { AdminConfig, SessionUser } from '../../shared/types';

export interface AdminToast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AdminContextValue {
  user: SessionUser | null;
  config: AdminConfig;
  loadingAuth: boolean;
  newInquiryCount: number;
  soundEnabled: boolean;
  browserAlertsEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  toggleBrowserAlerts: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshNewCount: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: SessionUser | null) => void;
  toast: (message: string, tone?: AdminToast['tone']) => void;
  handleAuthError: (err: unknown) => boolean;
}

const AdminContext = createContext<AdminContextValue | null>(null);

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<SessionUser | null>(null);
  const userRef = useRef<SessionUser | null>(null);
  const [config, setConfig] = useState<AdminConfig>({
    configured: true,
    missingEnvVars: [],
    demoMode: false,
  });
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [newInquiryCount, setNewInquiryCount] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState(false);
  const [activeToast, setActiveToast] = useState<AdminToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastToastRef = useRef<{ message: string; tone: AdminToast['tone']; at: number } | null>(
    null,
  );
  const prevNewCountRef = useRef<number | null>(null);

  const setUser = useCallback((next: SessionUser | null) => {
    userRef.current = next;
    setUserState(next);
  }, []);

  const toast = useCallback((message: string, tone: AdminToast['tone'] = 'info') => {
    const now = Date.now();
    if (
      lastToastRef.current &&
      lastToastRef.current.message === message &&
      lastToastRef.current.tone === tone &&
      now - lastToastRef.current.at < 4000
    ) {
      return;
    }
    lastToastRef.current = { message, tone, at: now };
    setActiveToast({
      id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
      message,
      tone,
    });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
      toastTimerRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const cfg = await adminApi.getConfig();
      if (cfg.data) setConfig(cfg.data);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOT_CONFIGURED' && err.missing) {
        setConfig({
          configured: false,
          missingEnvVars: err.missing,
          demoMode: false,
        });
        setUser(null);
        setLoadingAuth(false);
        return;
      }
    }
    try {
      const sess = await adminApi.getSession();
      setUser(sess.data ?? null);
    } catch {
      setUser(null);
    } finally {
      setLoadingAuth(false);
    }
  }, [setUser]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof ApiClientError && err.status === 401) {
        const wasSignedIn = userRef.current !== null;
        const onLoginScreen =
          typeof window !== 'undefined' &&
          (window.location.pathname === '/admin' || window.location.pathname === '/admin/');
        // Clear synchronously so concurrent 401s never trigger a second toast
        userRef.current = null;
        setUserState(null);
        if (wasSignedIn && !onLoginScreen) {
          toast('Your session expired. Please sign in again.', 'info');
        }
        return true;
      }
      return false;
    },
    [toast],
  );

  const refreshNewCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await adminApi.getInquiries();
      const rows = res.data || [];
      const count = rows.filter((r) => r.Status === 'New').length;
      if (prevNewCountRef.current !== null && count > prevNewCountRef.current) {
        const diff = count - prevNewCountRef.current;
        toast(`${diff} new ${diff === 1 ? 'inquiry' : 'inquiries'} arrived!`, 'info');
        if (soundEnabled) playSoftChime();
        if (
          browserAlertsEnabled &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          new Notification('Bhosale Holiday and Stay', {
            body: `${count} new ${count === 1 ? 'inquiry' : 'inquiries'} waiting in Admin.`,
          });
        }
      }
      prevNewCountRef.current = count;
      setNewInquiryCount(count);
    } catch (err) {
      handleAuthError(err);
    }
  }, [browserAlertsEnabled, handleAuthError, soundEnabled, toast, user]);

  // Poll every 60s while admin panel is open & signed in
  useEffect(() => {
    if (!user) {
      setNewInquiryCount(0);
      prevNewCountRef.current = null;
      return;
    }
    void refreshNewCount();
    const id = window.setInterval(() => void refreshNewCount(), 60_000);
    return () => window.clearInterval(id);
  }, [refreshNewCount, user]);

  // Dynamic browser tab title when new inquiries exist
  useEffect(() => {
    if (!user) return;
    document.title =
      newInquiryCount > 0
        ? `(${newInquiryCount}) New inquiries — Bhosale Admin`
        : 'Host Admin — Bhosale Holiday and Stay';
  }, [newInquiryCount, user]);

  const toggleBrowserAlerts = async () => {
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      toast('Browser notifications are not supported on this device.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserAlertsEnabled(true);
      toast('Browser notifications enabled.', 'success');
    } else {
      toast('Notification permission was declined.', 'error');
    }
  };

  const logout = async () => {
    userRef.current = null;
    try {
      await adminApi.logout();
    } catch {
      // ignore
    }
    setUser(null);
    toast('Signed out safely.', 'info');
  };

  return (
    <AdminContext.Provider
      value={{
        user,
        config,
        loadingAuth,
        newInquiryCount,
        soundEnabled,
        browserAlertsEnabled,
        setSoundEnabled,
        toggleBrowserAlerts,
        refreshSession,
        refreshNewCount,
        logout,
        setUser,
        toast,
        handleAuthError,
      }}
    >
      {children}

      {/* Floating Admin Toast — single, non-stacking, top below header on mobile */}
      {activeToast && (
        <div
          aria-live="polite"
          className="no-print fixed top-[68px] left-1/2 -translate-x-1/2 lg:top-auto lg:left-auto lg:translate-x-0 lg:bottom-5 lg:right-4 z-50 max-w-[92vw] lg:max-w-sm w-max"
        >
          <div
            key={activeToast.id}
            className={`rounded-2xl px-4 py-3 text-sm font-medium shadow-lg border text-center lg:text-left ${
              activeToast.tone === 'success'
                ? 'bg-palm text-white border-palm'
                : activeToast.tone === 'error'
                  ? 'bg-hibiscus text-white border-hibiscus'
                  : 'bg-kokum text-cream border-kokum'
            }`}
          >
            {activeToast.message}
          </div>
        </div>
      )}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
