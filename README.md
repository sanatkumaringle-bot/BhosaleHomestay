# Bhosale Holiday and Stay — Official Website & Host Admin Panel

Full-stack web application for **Bhosale Holiday and Stay**, a family-run Konkan homestay in Ratnagiri, Maharashtra, hosted by Susmej.

The app serves two areas from one domain:
- **Public Guest Website** (`/`, `/rooms`, `/rooms/:roomId`, `/food`, `/explore`, `/gallery`, `/reviews`, `/about`, `/plan`, `/book`, `/contact`)
- **Private Host Admin Panel** (`/admin`, `/admin/overview`, `/admin/inquiries`, `/admin/bookings`, `/admin/calendar`, `/admin/rooms`, `/admin/reviews`, `/admin/settings`) — code-split and protected by server-verified ID & password login with signed HTTP-only session cookies.

All reads and writes to the **Bhosale Holiday and Stay DB** Google Sheet go exclusively through the Express backend (`/api/*`) to the Google Apps Script Web App. No secrets, credentials, or database URLs are ever exposed to the browser.

---

## 1. Running Locally

### Prerequisites
- Node.js 20+ (or Bun)
- npm

### Quick Start
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template and fill in your server secrets:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack development server (Express + Vite on port 3000):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

### Production Build & Start
```bash
npm run build
npm start
```

### Run Unit Tests
```bash
npx tsx --test src/shared/validation.test.ts
```

---

## 2. Server Environment Variables (Secrets)

Configure these in `.env` locally or in your hosting provider's environment settings. **Never** prefix any secret with `VITE_`, and never commit `.env` to version control.

| Variable | Required | Description |
| --- | --- | --- |
| `APPS_SCRIPT_URL` | Yes | Deployed Google Apps Script Web App `/exec` URL connected to `Bhosale Holiday and Stay DB`. |
| `API_SECRET` | Yes | Shared secret sent from Express to Apps Script for public reads and submissions. Must match the Apps Script `API_SECRET` property. |
| `ADMIN_SECRET` | Yes | Shared secret sent from Express to Apps Script for all admin read/write actions. Must match the Apps Script `ADMIN_SECRET` property. |
| `SESSION_SECRET` | Yes | Long random string (`openssl rand -hex 32`) used to sign HTTP-only admin session cookies. |
| `ADMIN_USERNAME` | Yes | Host admin login ID (matched case-insensitively with spaces trimmed). Also sent as the `user` field to Google Apps Script so `AuditLog` records who made each change. |
| `ADMIN_PASSWORD` | Yes | Host admin login password (matched exactly using constant-time SHA-256 digest comparison). |
| `TURNSTILE_SECRET` | Optional | Cloudflare Turnstile secret key for bot protection on inquiry, contact, and review submissions. Skipped if unset. |
| `TURNSTILE_SITE_KEY` | Optional | Cloudflare Turnstile public site key paired with `TURNSTILE_SECRET`. |
| `ALLOWED_ORIGIN` | Optional | Comma-separated origin allow-list (e.g. `https://bhosaleholiday.com,https://www.bhosaleholiday.com`). Same-origin requests are always allowed. |
| `DEMO_MODE` | Optional | Set to `true` **only** for offline/demo previews with sample data. Default is `false`. |
| `PORT` | Optional | Server port (defaults to `3000`). |

---

## 3. Managing the Admin Login

There is a single Owner admin account with full access to all host operations (Overview, Inquiries, Bookings, Calendar, Rooms & Prices, Reviews, Settings, and Audit Log).

- **To change the admin ID or password**: edit the `ADMIN_USERNAME` or `ADMIN_PASSWORD` environment variable (secret) on your server/host and restart the app.
- **Sessions**: signed, HTTP-only, `Secure`, `SameSite=Strict` cookies lasting **12 hours of inactivity** by default, or **30 days** when *"Keep me signed in on this device"* is checked.
- **Brute-force protection**: every failed sign-in attempt adds a 1-second delay; 5 failed attempts from one IP within 15 minutes locks that IP for 15 minutes, and 20 failed attempts across all IPs in an hour enforces a 5-minute global cooldown.
- **Setup screen**: if any of `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `API_SECRET`, or `ADMIN_SECRET` is missing, `/admin` shows a setup notice listing only the missing variable names.

---

## 4. Demo Mode (`DEMO_MODE=true`)

Demo Mode lets you explore both the public site and the full Admin Panel without connecting to Google Sheets:

1. Set `DEMO_MODE=true` in `.env` and restart the server.
2. A clear **Demo Mode** banner appears, and `/admin` offers a one-click **Sign in to Demo Admin** button.
3. All edits stay in server memory for that session and **never** touch your live Google Sheet.
4. Before going live, ensure `DEMO_MODE` is unset or `false`.

---

## 5. Deploying

1. Build the frontend bundle: `npm run build`
2. Configure all required environment variables (`APPS_SCRIPT_URL`, `API_SECRET`, `ADMIN_SECRET`, `SESSION_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`) in your host (Cloud Run, Render, Railway, Fly.io, VPS, etc.).
3. Ensure `NODE_ENV=production` and start the server with `npm start` (runs `tsx server.ts`, serving both `/api/*` and the compiled `dist/` SPA on `PORT`).
4. Confirm `/robots.txt` blocks `/admin` and `/api/admin`, and `/sitemap.xml` lists only public routes.

---

## 6. Troubleshooting

| Symptom / Error | Likely Cause | How to Fix |
| --- | --- | --- |
| **`Unauthorized`** from Apps Script or `/api/admin/*` | `API_SECRET` or `ADMIN_SECRET` does not match the values stored in Apps Script Script Properties, or the admin session cookie expired. | Verify `API_SECRET` and `ADMIN_SECRET` match Apps Script exactly, then sign in again at `/admin`. |
| **`Too many attempts. Try again in 15 minutes.`** | 5 failed sign-in attempts occurred from your IP within 15 minutes. | Wait 15 minutes, confirm `ADMIN_USERNAME` and `ADMIN_PASSWORD` in your server secrets, and try again. |
| **`CONFLICT`** when creating a booking or blocking dates | Another `Confirmed` booking or `Blocked` date range already overlaps the requested room and dates (same-day checkout/checkin is allowed). | Open `/admin/calendar` to inspect existing bookings/blocks for that room, adjust dates, or choose a different room. |
| **Apps Script 302 redirect fails or drops POST body** | Google Apps Script Web Apps respond to `POST` with a `302` redirect to `script.googleusercontent.com`. | The Express bridge (`server/appsScript.ts`) sends `POST` with `Content-Type: text/plain;charset=utf-8` and `redirect: 'follow'`. Confirm your Apps Script deployment is set to **Execute as: Me** and **Who has access: Anyone**. |
| **Apps Script quota / temporary timeout** | Google Apps Script has daily execution and simultaneous request quotas, or occasional cold-start latency (>8s). | The backend pre-warms public data on startup, refreshes every 50 seconds in the background, and serves cached or built-in standard room details immediately if Sheets is temporarily unreachable. Admin writes clear and re-warm the cache immediately. |
