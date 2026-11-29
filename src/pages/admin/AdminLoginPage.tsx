import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { adminApi } from '../../api/client';
import { BrandLogo } from '../../components/public/BrandLogo';
import { useAdmin } from './AdminContext';

export function AdminLoginPage() {
  const { user, config, loadingAuth, setUser, toast } = useAdmin();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loadingAuth) {
    return (
      <div className="min-h-[100dvh] bg-cream flex items-center justify-center p-6">
        <div className="text-sm font-medium text-kokum/70">Checking host session...</div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/admin/overview" replace />;
  }

  const COOKIE_BLOCKED_MSG =
    'Sign-in worked but this browser blocked the login cookie. Open the site in its own browser tab (not inside the editor preview) and try again.';

  const verifyAndEnterDashboard = async (successToast: (u: { username: string }) => string) => {
    try {
      const sess = await adminApi.getSession();
      if (!sess.data) {
        setError(COOKIE_BLOCKED_MSG);
        return;
      }
      setUser(sess.data);
      toast(successToast(sess.data), 'success');
    } catch {
      setError(COOKIE_BLOCKED_MSG);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await adminApi.login(username, password, keepSignedIn);
      if (res.data) {
        setPassword('');
        await verifyAndEnterDashboard((u) => `Welcome back, ${u.username}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect ID or password.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await adminApi.loginDemo();
      if (res.data) {
        await verifyAndEnterDashboard(() => 'Signed in to Demo Admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login unavailable.');
    } finally {
      setBusy(false);
    }
  };

  const showSetupNotice = !config.configured;

  return (
    <>
      <Helmet>
        <title>Host Admin Sign In — Bhosale Holiday and Stay</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="min-h-[100dvh] bg-cream flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-[24px] bg-white border border-kokum/12 shadow-lg p-5 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo />
            <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-kokum/70">
              <Lock className="w-3.5 h-3.5 text-laterite" aria-hidden="true" />
              <span>Private Host Operations</span>
            </div>
            <h1 className="mt-2 font-display font-extrabold text-2xl text-kokum">
              Host Admin Sign In
            </h1>
            <p className="mt-1.5 text-sm text-ink/70">
              Sign in with your host admin ID and password.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl bg-hibiscus/10 border border-hibiscus/25 p-3.5 text-sm text-hibiscus flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {showSetupNotice ? (
            <div className="mt-6 rounded-2xl bg-sand/65 border border-kokum/15 p-4 text-xs text-kokum space-y-2.5">
              <p className="font-bold text-sm">Server Setup Required</p>
              <p className="text-ink/80 leading-relaxed">
                Set the following missing environment variables on the server and restart the app:
              </p>
              <ul className="space-y-1.5 pt-1">
                {config.missingEnvVars.map((varName) => (
                  <li key={varName}>
                    <code className="font-mono bg-white px-2 py-0.5 rounded border border-kokum/10 text-laterite font-semibold">
                      {varName}
                    </code>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <label className="block">
                <span className="block text-xs font-semibold text-kokum mb-1.5">ID</span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={busy}
                  placeholder="Enter your admin ID"
                  className="w-full min-h-[48px] lg:min-h-[44px] rounded-xl bg-cream/55 border border-kokum/15 px-3.5 text-base lg:text-sm text-ink focus:outline-none focus:ring-2 focus:ring-laterite/35 focus:border-laterite"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-semibold text-kokum mb-1.5">Password</span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    placeholder="Enter your password"
                    className="w-full min-h-[48px] lg:min-h-[44px] rounded-xl bg-cream/55 border border-kokum/15 pl-3.5 pr-12 text-base lg:text-sm text-ink focus:outline-none focus:ring-2 focus:ring-laterite/35 focus:border-laterite"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-kokum/65 hover:text-kokum hover:bg-sand/60 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-0.5 min-h-[36px]">
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(e) => setKeepSignedIn(e.target.checked)}
                  disabled={busy}
                  className="w-4 h-4 accent-laterite rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-ink/80">
                  Keep me signed in on this device
                </span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] lg:min-h-[46px] rounded-full btn-3d-primary px-6 py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          )}

          {/* Demo Mode Sign-In — strictly visible ONLY when server DEMO_MODE=true */}
          {config.demoMode && (
            <div className="mt-6 pt-5 border-t border-kokum/10">
              <div className="rounded-xl bg-mango/20 text-ink px-3 py-2 text-xs font-semibold text-center mb-3">
                Demo Mode Active — Sample Data Only (Never Writes to Sheet)
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemoLogin()}
                className="w-full min-h-[44px] rounded-full bg-kokum hover:bg-kokum/90 text-white px-4 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-mango" aria-hidden="true" />
                <span>Sign in to Demo Admin</span>
              </button>
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-kokum/10 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sea hover:text-kokum"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Return to public website</span>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
