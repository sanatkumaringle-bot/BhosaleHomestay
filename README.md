# Bhosale Holiday and Stay — Official Website

Official public website for **Bhosale Holiday and Stay**, a coastal Konkan homestay in Ratnagiri, Maharashtra, 2.7 km from Mandavi Beach.

Manage inquiries, bookings, rooms, prices, blocked dates, settings and reviews directly in the Google Sheet.

---

## Architecture

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Motion.
- **Public API**: Serverless Node.js functions in `/api` (run directly on Vercel and mounted locally by `server.ts`), proxying read/write requests to your Google Apps Script Web App so secrets never reach the browser.
  - `GET /api/public/rooms` — active rooms and prices (CDN cached: `s-maxage=60, stale-while-revalidate=300`)
  - `GET /api/public/settings` — homestay contact details, check-in/out times, policies, rating
  - `GET /api/public/reviews` — approved guest reviews
  - `GET /api/public/unavailable` — unavailable dates (confirmed bookings + blocked dates)
  - `GET /api/public/config` — public runtime flags
  - `POST /api/public/inquiry` — submits enquiries and booking requests (with validation, honeypot, minimum submit time, and rate limiting)
  - `POST /api/public/review` — submits guest reviews (saved as Pending in the Sheet)
- **Bookings**: All booking forms submit a booking **request** only, saved to the Google Sheet, followed by a confirmation screen with the Inquiry ID and a pre-filled **Confirm on WhatsApp** button.

---

## Environment Variables (Server Only)

Copy `.env.example` to `.env` for local development, or add these in **Vercel Project Settings → Environment Variables**. Never prefix them with `VITE_` or commit real values.

| Variable | Description |
| --- | --- |
| `APPS_SCRIPT_URL` | Deployed Google Apps Script Web App `/exec` URL connected to your Google Sheet |
| `API_SECRET` | Shared secret matching `API_SECRET` in your Apps Script Script Properties |

---

## Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

To preview locally with sample data (without connecting to a live Google Sheet):

```bash
DEMO_MODE=true npm run dev
```

To build and run the production bundle locally:

```bash
npm run build
npm start
```

---

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Vercel auto-detects Vite (`npm run build`, output `dist`) and deploys `/api/*.ts` as Node.js serverless functions (`maxDuration: 15` in `vercel.json`).
3. Set `APPS_SCRIPT_URL` and `API_SECRET` in **Settings → Environment Variables** (Production & Preview).
4. Redeploy. All public routes (`/`, `/rooms`, `/book`, `/food`, `/explore`, `/gallery`, `/reviews`, `/about`, `/plan`, `/contact`) rewrite cleanly to `/index.html` on direct visit or refresh, and unknown URLs render the site's 404 page.

---

## Troubleshooting

- **Rooms show fallback data or "unreachable" banner**: Verify `APPS_SCRIPT_URL` ends with `/exec`, the Apps Script Web App is deployed with access set to "Anyone", and `API_SECRET` matches the Script Property.
- **Form submission rejected**: Public forms require at least 3 seconds on the page, valid Indian mobile numbers (10 digits starting with 6–9), and allow up to 5 submissions per IP per hour.
