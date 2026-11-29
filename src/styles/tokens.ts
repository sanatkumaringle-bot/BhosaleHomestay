// Shared Konkan design tokens for Bhosale Holiday and Stay (public site + admin panel)

export const KONKAN_COLORS = {
  laterite: '#A8432A', // Primary buttons, active states, logo
  kokum: '#4A1D2E', // Headings, footer, dark bands, admin sidebar
  palm: '#2F6B3F', // Icons, success
  sea: '#1E7F9C', // Links, glass tints, info
  mango: '#F4A300', // Highlights, stars, CTA on dark, "New" highlights
  cream: '#FBF3E4', // Page background
  sand: '#F1E0C5', // Soft sections
  white: '#FFFFFF',
  hibiscus: '#E23D75', // Funky 10% on public site; alerts in admin
  ink: '#2A1C16', // Primary body text
} as const;

export const GLASS_TOKENS = {
  overPhotoBg: 'rgba(255, 255, 255, 0.16)',
  overCreamBg: 'rgba(251, 243, 228, 0.72)',
  fallbackBg: 'rgba(251, 243, 228, 0.92)',
  blur: 'blur(18px) saturate(140%)',
  border: '1px solid rgba(255, 255, 255, 0.45)',
  radiusPx: 24,
  shadow: '0 12px 40px rgba(74, 29, 46, 0.18)',
} as const;

export const MOTION_3D_TOKENS = {
  perspectivePx: 1000,
  maxTiltDeg: 6,
  revealRotateXDeg: 8,
  settleEasing: 'cubic-bezier(0.16, 1, 0.3, 1)',
} as const;
