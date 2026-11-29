import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  BedDouble,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  Compass,
  Home,
  Images,
  Info,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { PROPERTY_FACTS } from '../../data/siteFacts';
import { useFocusTrap, useKeyboardOpen, useScrollLock } from '../../hooks/useMobileUX';
import { buildWhatsAppUrl } from '../../shared/validation';
import { BrandLogo } from './BrandLogo';

interface NavLinkItem {
  to: string;
  label: string;
  end?: boolean;
  icon: typeof Home;
}

const PRIMARY_NAV: NavLinkItem[] = [
  { to: '/', label: 'Home', end: true, icon: Home },
  { to: '/rooms', label: 'Rooms', icon: BedDouble },
  { to: '/food', label: 'Food', icon: Utensils },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/gallery', label: 'Gallery', icon: Images },
  { to: '/reviews', label: 'Reviews', icon: Star },
  { to: '/about', label: 'About', icon: Info },
];

const MORE_NAV: NavLinkItem[] = [
  { to: '/plan', label: 'Plan Your Stay', icon: ClipboardList },
  { to: '/contact', label: 'Contact', icon: Phone },
];

const DRAWER_LINKS: NavLinkItem[] = [...PRIMARY_NAV, ...MORE_NAV];

export function PublicLayout() {
  const { settings, staleNotice, config } = usePublicData();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const keyboardOpen = useKeyboardOpen();

  const [scrolled, setScrolled] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const moreRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [swipeOffset, setSwipeOffset] = useState(0);

  const closeDrawer = useCallback(() => {
    setMobileMenuOpen(false);
    setSwipeOffset(0);
  }, []);

  useScrollLock(mobileMenuOpen);
  useFocusTrap(drawerRef, mobileMenuOpen, menuButtonRef, closeDrawer);

  // Close menus & scroll to top on route change
  useEffect(() => {
    setMoreOpen(false);
    setMobileMenuOpen(false);
    setSwipeOffset(0);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const isMoreActive = location.pathname === '/plan' || location.pathname === '/contact';
  const phoneHref = settings.phone ? `tel:${settings.phone.replace(/\s+/g, '')}` : '/contact';
  const whatsappUrl = settings.whatsapp
    ? buildWhatsAppUrl(
        settings.whatsapp,
        'Namaste! I would like to enquire about rooms at Bhosale Holiday and Stay, Ratnagiri.',
      )
    : '/contact';

  const handleDrawerTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleDrawerTouchMove = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dx > 0 && dx > dy) {
      setSwipeOffset(Math.min(dx, 240));
    }
  };

  const handleDrawerTouchEnd = () => {
    if (swipeOffset > 72) {
      closeDrawer();
    } else {
      setSwipeOffset(0);
    }
    swipeStartRef.current = null;
  };

  const hideBottomDock = mobileMenuOpen || keyboardOpen;

  return (
    <div className="min-h-full min-h-[100dvh] flex flex-col bg-cream text-ink">
      {/* Demo mode indicator — ONLY visible when DEMO_MODE=true */}
      {config.demoMode && (
        <div className="bg-mango text-ink text-center text-xs font-semibold py-1.5 px-4">
          Demo Mode — Sample data only. Changes do not write to the live Google Sheet.
        </div>
      )}

      {/* Offline / Cached fallback friendly note */}
      {staleNotice && (
        <div
          role="status"
          className="bg-sand text-kokum text-center text-xs font-medium py-1.5 px-4 border-b border-kokum/10"
        >
          {staleNotice}
        </div>
      )}

      {/* STICKY/FIXED GLASS PILL NAVBAR: 56px compact on mobile (<1024px) with 12px side margin; 64px -> 56px on desktop */}
      <header className="fixed top-0 inset-x-0 lg:sticky lg:top-0 z-40 px-3 lg:px-4 pt-2 lg:pt-4 pointer-events-none">
        <div
          className={`pointer-events-auto mx-auto max-w-[1200px] rounded-full transition-all duration-200 mobile-glass-bar h-[56px] ${
            scrolled ? 'lg:glass-cream-strong lg:h-[56px]' : 'lg:glass-cream lg:h-[64px]'
          } pl-3 pr-1.5 sm:px-4 lg:px-5 grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[auto_1fr_auto] items-center gap-2 lg:gap-3`}
        >
          {/* Left column: Logo & exact name on one line */}
          <Link
            to="/"
            className="min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sea rounded-full py-1"
            aria-label="Bhosale Holiday and Stay Home"
          >
            <BrandLogo compact />
          </Link>

          {/* Center column: Links truly centered on desktop */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center justify-center gap-1 xl:gap-2"
          >
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative px-3 py-2 text-[15px] font-medium whitespace-nowrap shrink-0 rounded-full transition-colors ${
                    isActive ? 'text-kokum' : 'text-ink/80 hover:text-kokum'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="public-nav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-white/80 border border-kokum/10 shadow-xs -z-10"
                      />
                    )}
                    {item.label}
                  </>
                )}
              </NavLink>
            ))}

            {/* More Dropdown (Plan Your Stay & Contact ONLY — NO Admin link) */}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((o) => !o)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`relative inline-flex items-center gap-1 px-3 py-2 text-[15px] font-medium whitespace-nowrap shrink-0 rounded-full transition-colors cursor-pointer ${
                  isMoreActive ? 'text-kokum' : 'text-ink/80 hover:text-kokum'
                }`}
              >
                {isMoreActive && (
                  <motion.span
                    layoutId="public-nav-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-white/80 border border-kokum/10 shadow-xs -z-10"
                  />
                )}
                <span>More</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence>
                {moreOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-48 rounded-[20px] glass-cream-strong p-1.5 shadow-xl"
                  >
                    {MORE_NAV.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        role="menuitem"
                        className={({ isActive }) =>
                          `block px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-laterite text-white'
                              : 'text-ink hover:bg-sand/70 hover:text-kokum'
                          }`
                        }
                      >
                        {item.label}
                      </NavLink>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          {/* Right column: Book Now button (desktop) / 44px round glass menu button (mobile) */}
          <div className="flex items-center justify-end shrink-0">
            <Link
              to="/book"
              className="hidden lg:inline-flex items-center justify-center rounded-full btn-3d-primary px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
            >
              Book Now
            </Link>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              className="lg:hidden w-11 h-11 rounded-full bg-white/75 border border-kokum/10 flex items-center justify-center text-kokum cursor-pointer active:scale-95 transition-transform"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* COMPACT MOBILE GLASS SIDE DRAWER (Right side, min(86vw, 360px), 40% dark dim backdrop, NO Admin link) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex justify-end items-start">
            {/* Dark 40% dim layer (no full-screen blur for smooth mobile performance) */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={closeDrawer}
              className="fixed inset-0 bg-ink/40"
            />

            {/* Side Drawer Panel */}
            <motion.aside
              id="mobile-nav-drawer"
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation"
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: swipeOffset }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
              transition={{
                duration: prefersReducedMotion ? 0.01 : swipeOffset > 0 ? 0 : 0.25,
                ease: [0.16, 1, 0.3, 1],
              }}
              onTouchStart={handleDrawerTouchStart}
              onTouchMove={handleDrawerTouchMove}
              onTouchEnd={handleDrawerTouchEnd}
              className="relative z-10 w-[min(86vw,360px)] max-h-[100dvh] overflow-y-auto mobile-glass-bar rounded-bl-[24px] shadow-2xl flex flex-col"
            >
              {/* 1. Header row: logo, "Bhosale Holiday and Stay", close button */}
              <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-kokum/10 shrink-0">
                <Link
                  to="/"
                  onClick={closeDrawer}
                  className="min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sea rounded-lg"
                >
                  <BrandLogo compact />
                </Link>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close navigation menu"
                  className="w-11 h-11 shrink-0 rounded-full bg-white/80 border border-kokum/10 flex items-center justify-center text-kokum cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 2. Compact link list (48px row height, icon on each row, thin dividers, Laterite left bar for active) */}
              <nav aria-label="Mobile navigation links" className="divide-y divide-kokum/8 px-2 py-1">
                {DRAWER_LINKS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.to}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        delay: prefersReducedMotion ? 0 : 0.03 + idx * 0.02,
                        duration: prefersReducedMotion ? 0.01 : 0.2,
                      }}
                    >
                      <NavLink
                        to={item.to}
                        end={item.end}
                        onClick={closeDrawer}
                        className={({ isActive }) =>
                          `relative min-h-[48px] px-3.5 flex items-center gap-3 rounded-xl text-[15px] font-display font-semibold transition-colors ${
                            isActive
                              ? 'bg-laterite/10 text-laterite before:content-[""] before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3.5px] before:rounded-full before:bg-laterite'
                              : 'text-kokum hover:bg-white/60'
                          }`
                        }
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0 opacity-85" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </motion.div>
                  );
                })}
              </nav>

              {/* 3. Two quick-action buttons side by side: Call and WhatsApp */}
              <div className="px-4 pt-3 pb-2 border-t border-kokum/10 grid grid-cols-2 gap-2.5 shrink-0">
                {settings.phone ? (
                  <a
                    href={phoneHref}
                    onClick={closeDrawer}
                    className="min-h-[44px] rounded-xl bg-white border border-kokum/15 text-kokum text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-sand/50 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-laterite" aria-hidden="true" />
                    <span>Call</span>
                  </a>
                ) : (
                  <Link
                    to="/contact"
                    onClick={closeDrawer}
                    className="min-h-[44px] rounded-xl bg-white border border-kokum/15 text-kokum text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-sand/50 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-laterite" aria-hidden="true" />
                    <span>Call</span>
                  </Link>
                )}

                {settings.whatsapp ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeDrawer}
                    className="min-h-[44px] rounded-xl bg-palm/12 border border-palm/25 text-palm text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-palm hover:text-white transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                ) : (
                  <Link
                    to="/contact"
                    onClick={closeDrawer}
                    className="min-h-[44px] rounded-xl bg-palm/12 border border-palm/25 text-palm text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-palm hover:text-white transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </Link>
                )}
              </div>

              {/* 4. Full-width Book Now button at bottom */}
              <div className="px-4 pt-1.5 pb-[calc(1rem+env(safe-area-inset-bottom))] shrink-0">
                <Link
                  to="/book"
                  onClick={closeDrawer}
                  className="w-full min-h-[48px] rounded-full btn-3d-primary px-5 py-3 text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Book Now</span>
                </Link>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* MAIN CONTENT: exact 72px (56px top bar + 16px) top clearance below 1024px */}
      <main className="flex-1 w-full min-w-0 pt-[72px] lg:pt-0">
        <Outlet />
      </main>

      {/* KOKUM MAROON FOOTER (compact & centred on mobile; bottom padding clears raised dock + 24px; ONLY place with tiny Admin link) */}
      <footer className="bg-kokum text-cream/90 mt-8 lg:mt-16">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-10 lg:pt-12 pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pb-8 text-center md:text-left">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 pb-8 md:pb-10 border-b border-white/15">
            <div className="flex flex-col items-center md:items-start">
              <BrandLogo variant="light" />
              <p className="mt-3 text-sm text-cream/75 max-w-xs leading-relaxed">
                {PROPERTY_FACTS.tagline}
              </p>
            </div>

            <div>
              <h2 className="font-display font-semibold text-white text-sm tracking-wide mb-3">
                Explore the Stay
              </h2>
              <ul className="flex flex-wrap justify-center md:grid md:grid-cols-2 gap-x-4 gap-y-2 text-sm text-cream/80">
                <li>
                  <Link to="/rooms" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Rooms
                  </Link>
                </li>
                <li>
                  <Link to="/food" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Food &amp; Dining
                  </Link>
                </li>
                <li>
                  <Link to="/explore" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Explore Ratnagiri
                  </Link>
                </li>
                <li>
                  <Link to="/gallery" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Gallery
                  </Link>
                </li>
                <li>
                  <Link to="/reviews" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Guest Reviews
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-mango transition-colors py-0.5 inline-block">
                    About Susmej
                  </Link>
                </li>
                <li>
                  <Link to="/plan" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Plan Your Stay
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-mango transition-colors py-0.5 inline-block">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            <div className="flex flex-col items-center md:items-start">
              <h2 className="font-display font-semibold text-white text-sm tracking-wide mb-3">
                Connect Directly
              </h2>
              <div className="flex flex-wrap justify-center md:justify-start items-center gap-2.5">
                {settings.phone && (
                  <a
                    href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                    aria-label="Call Bhosale Holiday and Stay"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-laterite text-white flex items-center justify-center transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                )}
                {settings.whatsapp && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp Bhosale Holiday and Stay"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-palm text-white flex items-center justify-center transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                )}
                {settings.email && (
                  <a
                    href={`mailto:${settings.email}`}
                    aria-label="Email Bhosale Holiday and Stay"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-sea text-white flex items-center justify-center transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                )}
                <Link
                  to="/contact"
                  aria-label="View location and directions"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-mango hover:text-ink text-white flex items-center justify-center transition-colors"
                >
                  <MapPin className="w-4 h-4" />
                </Link>
              </div>
              <p className="mt-3 text-xs text-cream/65">
                Ratnagiri, Maharashtra · {PROPERTY_FACTS.host.replyTime}
              </p>
            </div>
          </div>

          {/* Bottom copyright row with the ONLY visible Admin link (tiny, low-contrast, far right) */}
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 text-xs text-cream/60">
            <p>© {new Date().getFullYear()} Bhosale Holiday and Stay. All rights reserved.</p>
            <Link
              to="/admin"
              aria-label="Admin sign in"
              className="text-[11px] text-cream/40 hover:text-cream/75 transition-colors px-1 py-0.5"
            >
              Admin
            </Link>
          </div>
        </div>
      </footer>

      {/* MOBILE BOTTOM GLASS DOCK (<1024px): 4 equal items, 22px icons, 11px labels, hidden when keyboard or drawer open */}
      {!hideBottomDock && (
        <nav
          aria-label="Quick mobile navigation"
          data-mobile-dock="true"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1 pointer-events-none"
        >
          <div className="pointer-events-auto mx-auto max-w-md rounded-[22px] mobile-glass-bar grid grid-cols-4 items-center px-1.5 py-1.5">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] leading-tight font-medium ${
                  isActive ? 'text-laterite font-semibold' : 'text-ink/75'
                }`
              }
            >
              <Home className="w-[22px] h-[22px]" aria-hidden="true" />
              <span>Home</span>
            </NavLink>

            <NavLink
              to="/rooms"
              className={({ isActive }) =>
                `min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] leading-tight font-medium ${
                  isActive ? 'text-laterite font-semibold' : 'text-ink/75'
                }`
              }
            >
              <BedDouble className="w-[22px] h-[22px]" aria-hidden="true" />
              <span>Rooms</span>
            </NavLink>

            <Link
              to="/book"
              className="-mt-3.5 min-h-[48px] mx-1 rounded-2xl btn-3d-primary flex flex-col items-center justify-center gap-0.5 text-[11px] leading-tight font-semibold"
            >
              <CalendarCheck className="w-[22px] h-[22px]" aria-hidden="true" />
              <span>Book</span>
            </Link>

            {settings.whatsapp ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] leading-tight font-medium text-palm"
              >
                <MessageCircle className="w-[22px] h-[22px]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            ) : (
              <Link
                to="/contact"
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] leading-tight font-medium text-palm"
              >
                <MessageCircle className="w-[22px] h-[22px]" aria-hidden="true" />
                <span>WhatsApp</span>
              </Link>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
