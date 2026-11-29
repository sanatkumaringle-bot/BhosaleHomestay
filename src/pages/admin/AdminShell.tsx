import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  BedDouble,
  Bell,
  BellOff,
  CalendarDays,
  CalendarRange,
  Inbox,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Settings,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BrandLogo } from '../../components/public/BrandLogo';
import { useFocusTrap, useKeyboardOpen, useScrollLock } from '../../hooks/useMobileUX';
import { useAdmin } from './AdminContext';

function useISTClock() {
  const [time, setTime] = useState('');
  useEffect(() => {
    const update = () => {
      setTime(
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date()),
      );
    };
    update();
    const id = window.setInterval(update, 30_000);
    return () => window.clearInterval(id);
  }, []);
  return time;
}

export function AdminShell() {
  const {
    user,
    config,
    loadingAuth,
    newInquiryCount,
    soundEnabled,
    browserAlertsEnabled,
    setSoundEnabled,
    toggleBrowserAlerts,
    logout,
  } = useAdmin();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const moreSheetRef = useRef<HTMLDivElement>(null);
  const keyboardOpen = useKeyboardOpen();
  const istTime = useISTClock();

  useScrollLock(moreOpen);
  useFocusTrap(moreSheetRef, moreOpen, moreBtnRef, () => setMoreOpen(false));

  if (loadingAuth) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center text-sm text-kokum">
        Loading Host Admin...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin" replace />;
  }

  const navItems = [
    { to: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
    {
      to: '/admin/inquiries',
      label: 'Inquiries',
      icon: Inbox,
      badge: newInquiryCount > 0 ? newInquiryCount : undefined,
    },
    { to: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
    { to: '/admin/calendar', label: 'Calendar', icon: CalendarRange },
    { to: '/admin/rooms', label: 'Rooms & Prices', icon: BedDouble },
    { to: '/admin/reviews', label: 'Reviews', icon: Star },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="min-h-[100dvh] flex bg-cream text-ink pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0">
        {/* DESKTOP KOKUM MAROON SIDEBAR */}
        <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-kokum text-cream p-5 sticky top-0 h-[100dvh]">
          <div className="pb-5 border-b border-white/12">
            <BrandLogo variant="light" compact />
            <div className="mt-2 text-[11px] text-cream/65">Host Operations Panel</div>
          </div>

          <nav aria-label="Admin navigation" className="mt-5 flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-laterite text-white shadow-sm'
                        : 'text-cream/80 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {item.badge !== undefined && (
                      <span className="rounded-full bg-mango text-ink text-[11px] font-bold px-2 py-0.5 tabular-nums">
                        {item.badge}
                      </span>
                    )}
                  </span>
                </NavLink>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-white/12 space-y-3">
            <div className="rounded-xl bg-white/8 p-3 text-xs">
              <div className="font-semibold text-white truncate">{user.name || user.username}</div>
              <div className="text-cream/65 flex items-center justify-between mt-0.5">
                <span className="truncate">{user.username}</span>
                <span className="ml-2 shrink-0 rounded bg-mango/20 text-mango px-1.5 py-0.5 text-[10px] font-bold">
                  {user.role}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full min-h-[42px] rounded-xl bg-white/10 hover:bg-white/18 text-cream text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        </aside>

        {/* MAIN COLUMN */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Light Glass Top Bar */}
          <header className="no-print sticky top-0 z-30 mobile-glass-bar lg:glass-admin min-h-[56px] px-3 sm:px-6 py-2 lg:py-3 flex items-center justify-between gap-2 sm:gap-3 border-b border-kokum/10 lg:border-b-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <span className="lg:hidden font-display font-bold text-kokum text-sm truncate">
                Bhosale Admin
              </span>
              {config.demoMode && (
                <span className="rounded-full bg-mango/25 text-ink px-2 sm:px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-bold whitespace-nowrap">
                  Demo
                </span>
              )}
              <span className="hidden sm:inline text-xs text-ink/65 tabular-nums whitespace-nowrap">
                IST {istTime}
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label={soundEnabled ? 'Mute inquiry alert chime' : 'Enable inquiry alert chime'}
                aria-pressed={soundEnabled}
                className={`min-h-[44px] lg:min-h-[40px] min-w-[44px] lg:min-w-0 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  soundEnabled
                    ? 'bg-palm/12 border-palm/25 text-palm'
                    : 'bg-white border-kokum/12 text-ink/70'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">Chime</span>
              </button>

              <button
                type="button"
                onClick={toggleBrowserAlerts}
                aria-label={
                  browserAlertsEnabled
                    ? 'Disable browser notifications'
                    : 'Enable browser notifications'
                }
                aria-pressed={browserAlertsEnabled}
                className={`min-h-[44px] lg:min-h-[40px] min-w-[44px] lg:min-w-0 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  browserAlertsEnabled
                    ? 'bg-sea/12 border-sea/25 text-sea'
                    : 'bg-white border-kokum/12 text-ink/70'
                }`}
              >
                {browserAlertsEnabled ? (
                  <Bell className="w-4 h-4" />
                ) : (
                  <BellOff className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Alerts</span>
              </button>

              <button
                type="button"
                onClick={logout}
                aria-label="Log out"
                className="lg:hidden min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-kokum/12 text-xs font-semibold text-kokum inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Page Outlet */}
          <main className="flex-1 p-3.5 sm:p-6 max-w-[1440px] w-full mx-auto min-w-0">
            <Outlet />
          </main>
        </div>

        {/* MOBILE BOTTOM TAB BAR (Overview, Inquiries, Bookings, Calendar, More) */}
        <nav
          aria-label="Mobile admin navigation"
          aria-hidden={keyboardOpen || moreOpen}
          className={`no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-kokum text-cream border-t border-white/15 px-1 pb-[env(safe-area-inset-bottom)] grid grid-cols-5 transition-transform duration-200 ${
            keyboardOpen || moreOpen ? 'translate-y-full pointer-events-none' : 'translate-y-0'
          }`}
        >
          {[
            { to: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
            { to: '/admin/inquiries', label: 'Inquiries', icon: Inbox, badge: newInquiryCount },
            { to: '/admin/bookings', label: 'Bookings', icon: CalendarDays },
            { to: '/admin/calendar', label: 'Calendar', icon: CalendarRange },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium relative ${
                    isActive ? 'text-mango font-semibold' : 'text-cream/75'
                  }`
                }
              >
                <Icon className="w-[22px] h-[22px]" aria-hidden="true" />
                <span className="truncate max-w-full px-0.5">{tab.label}</span>
                {tab.badge ? (
                  <span className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-mango text-ink text-[10px] font-bold flex items-center justify-center">
                    {tab.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
          <button
            ref={moreBtnRef}
            type="button"
            onClick={() => setMoreOpen(true)}
            className="min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-cream/75 cursor-pointer"
          >
            <MoreHorizontal className="w-[22px] h-[22px]" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>

        {/* Mobile More Sheet */}
        {moreOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More admin sections"
            className="no-print lg:hidden fixed inset-0 z-50 bg-ink/45 flex items-end"
            onClick={() => setMoreOpen(false)}
          >
            <div
              ref={moreSheetRef}
              className="w-full rounded-t-[24px] bg-cream p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-2 shadow-2xl max-h-[85dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-2 border-b border-kokum/10">
                <span className="font-display font-bold text-kokum truncate pr-2">
                  {user.username} ({user.role})
                </span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="w-11 h-11 rounded-full bg-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {[
                { to: '/admin/rooms', label: 'Rooms & Prices', icon: BedDouble },
                { to: '/admin/reviews', label: 'Reviews', icon: Star },
                { to: '/admin/settings', label: 'Settings & Audit Log', icon: Settings },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className="min-h-[48px] px-4 rounded-xl bg-white border border-kokum/10 flex items-center gap-3 font-semibold text-sm text-kokum"
                  >
                    <Icon className="w-4 h-4 text-laterite shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void logout();
                }}
                className="w-full min-h-[48px] rounded-xl bg-kokum text-white font-semibold text-sm flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Log out
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
