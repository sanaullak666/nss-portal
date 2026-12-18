# Pondicherry University — NSS Volunteer Management System

Full-stack **National Service Scheme (NSS) Volunteer Management System** for Pondicherry University, built on Node.js + Express 4, PostgreSQL (Supabase), and React (Vite + Tailwind CSS + Recharts), ready for Vercel Serverless deployment.

---

## Features & Roles

### Public (No Login Required)
- **Volunteer Registration (`/`)**: Multi-section form with unit-filtered departments, auto NSS unit mapping (`UNIT 1`, `UNIT 2`, `UNIT 5`, `UNIT 6`), age calculation, magic-byte validated certificate upload (stored in Postgres `BYTEA`), duplicate checks (`univ_reg_no`, `email`, encrypted Aadhaar hash), and open/closed portal toggle.
- **Success Confirmation (`/success/:registrationId`)**: Displays generated Registration ID, unit, WhatsApp link, and PDF receipt download.
- **Two-Step Status Tracking (`/track-registration`)**: Initial search reveals only application status and unit; full details and PDF receipt unlock only after verifying Date of Birth or Registered Email.
- **Public Certificate Verification (`/verify/:code`)**: Verifies authenticity of event and completion certificates via QR code or verification code without exposing personal contact data.

### Role-Based Portals
- **Admin (`admin`)**:
  - Two-factor Email OTP login + 5-minute trusted device + 5-minute idle timeout.
  - Manage unit coordinators (`/admin/coordinators`: create, deactivate, reset temporary password).
  - System-wide analytics dashboard with Recharts (`/admin/dashboard`) & audit log.
  - Review, edit, delete, select/reject (single & bulk) applicants across all units (`/admin/applicants`).
  - Manage events, attendance, certificate issuance, required completion hours setting, Excel exports, and university-wide email announcements.
- **NSS Coordinator (`coordinator`)**:
  - Two-factor Email OTP login, strictly scoped to a single unit (`UNIT 1`, `UNIT 2`, `UNIT 5`, or `UNIT 6`) enforced in server SQL queries.
  - Unit applicant review, single/bulk selection (automatically creates volunteer login + sends credentials email), rejection emails, and credential resend if email fails.
  - Unit event CRUD, signup approval/rejection, live rotating QR + 6-digit attendance check-in screen, manual marking, transactional hour verification, unit certificate issuance, and unit announcements.
- **Volunteer (`volunteer`)**:
  - Account auto-created upon selection; direct email + password login with forced password change on first login.
  - Dashboard with service hours progress bar toward required hours (default `120`), attendance history, upcoming events, announcements, and transparent event recommendations (`/volunteer/dashboard`).
  - Event browsing & sign-up (`/volunteer/events`), camera/code QR check-in (`/volunteer/checkin`), on-demand PDF certificates (`/volunteer/certificates`), and profile editing (`/volunteer/profile`).

---

## Project Structure

```text
nss/
├── api/index.js                 # Vercel serverless entry point exporting Express app
├── client/                      # React frontend (Vite + Tailwind + Axios + Recharts)
│   └── src/
│       ├── api/                 # Axios client with withCredentials & X-CSRF-Token
│       ├── components/          # Shared UI & Recharts analytics components
│       ├── context/             # AuthContext
│       ├── hooks/
│       ├── layouts/             # PublicLayout & role-based DashboardLayout sidebar
│       ├── pages/               # Public, Admin, Coordinator & Volunteer pages
│       └── routes/              # ProtectedRoute & GuestOnlyRoute guards
├── public/images/               # Pondicherry University & NSS branding assets
├── server/
│   ├── app.js                   # Express app, session store, API mounts & SPA fallback
│   ├── config/                  # constants.js, database.js, env.js
│   ├── controllers/             # API controllers
│   ├── middleware/              # authMiddleware, csrfMiddleware, rateLimiter, uploadMiddleware, validationMiddleware
│   ├── migrations/              # Versioned SQL & JS migrations (001-010) + run.js
│   ├── models/                  # PostgreSQL models
│   ├── routes/                  # Express /api/* routers
│   └── utils/                   # crypto (AES-256-GCM), qrToken, pdfGenerator, certificatePdfGenerator, excelExporter, emailService, auditLogger
├── .env.example
├── package.json
├── PHASES.md
└── vercel.json
```

---

## Setup & Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in the required variables:
   - `DATABASE_URL` (or `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`)
   - `SESSION_SECRET`: Strong random string (startup aborts if missing).
   - `AADHAAR_ENCRYPTION_KEY`: **64-character hex string (32 bytes)** for AES-256-GCM encryption:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
   - `DEFAULT_ADMIN_EMAIL` & `DEFAULT_ADMIN_PASSWORD`: Used only by migration `003` when seeding an empty `admins` table (`must_change_password` is forced on first login).
   - `GMAIL_USER` & `GMAIL_PASS`: Gmail account and App Password for Nodemailer.
   - `OTP_OVERRIDE_EMAIL` *(optional, dev only)*: When set, routes all 2FA login OTPs and password-reset OTPs to this email address instead of each user's email.
   - `COOKIE_SECURE`: Set to `false` locally over HTTP and `true` in HTTPS production (Vercel).

> **CRITICAL BACKUP NOTE (`AADHAAR_ENCRYPTION_KEY`)**:
> Aadhaar numbers are encrypted in PostgreSQL with AES-256-GCM and indexed using an HMAC derived from `AADHAAR_ENCRYPTION_KEY`. **Back up `AADHAAR_ENCRYPTION_KEY` in a secure secrets manager.** Losing or rotating this key without re-encrypting existing rows will prevent Aadhaar decryption and duplicate-Aadhaar lookup matching.

---

## Database Migrations

Versioned migrations live in `server/migrations/` and are tracked in the `schema_migrations` table:

```bash
npm run migrate
```

Never drop the legacy `admins` table manually if existing tooling depends on it; Migration `005` copied existing admins into `users` while preserving `admins` untouched.

---

## Running Locally

1. Install backend & frontend dependencies and run migrations:
   ```bash
   npm install
   npm run build
   npm run migrate
   ```
2. **Option A — Single-server production preview** (Express serves built `client/dist` + `/api`):
   ```bash
   npm start
   ```
   Visit `http://localhost:3000`.
3. **Option B — Development mode** (Express API + Vite HMR dev proxy on same origin):
   - Terminal 1: `npm run dev` (Express on port `3000`)
   - Terminal 2: `npm run dev:client` (Vite on `http://localhost:5173`, proxying `/api`, `/images`, `/uploads` to `3000`)

---

## Deploying to Vercel

1. Connect the repository to Vercel.
2. Add all production environment variables from `.env.example` in Vercel Project Settings (with `COOKIE_SECURE=true`).
3. Ensure database migrations have been run (`npm run migrate`) against your production Supabase database.
4. `vercel.json` runs `npm run build` (`client/dist`), routes all requests through `api/index.js` (Express `/api/*` + SPA fallback), and configures the daily `/api/ping` keep-alive cron job.

---

## Web Push & Every-Minute Scheduled Notification Setup

On Vercel Hobby, `vercel.json` only permits daily crons (`0 4 * * *` on `/api/ping`), and client polling in `useAutoRefresh.js` pauses when tabs or installed PWAs are backgrounded/closed. To deliver scheduled **Event Open**, **Event Live (Attendance)**, and **OD Window Open** notifications while apps are closed:

1. **Set Required Environment Variables (Vercel / `.env`)**:
   - Generate VAPID keys once with:
     ```bash
     npx web-push generate-vapid-keys
     ```
   - `VAPID_PUBLIC_KEY`: Base64url public key.
   - `VAPID_PRIVATE_KEY`: Base64url private key.
   - `VAPID_SUBJECT`: Must begin with `mailto:` or `https://` (e.g. `mailto:nss@pondiuni.edu.in`). Missing `mailto:` causes Web Push services to reject deliveries.
   - `CRON_SECRET`: Random bearer/query secret protecting `GET /api/cron/notifications`.
   - You can inspect active VAPID health and your device subscriptions at `GET /api/notifications/debug`.

2. **Configure an External Cron Trigger (`GET /api/cron/notifications`)**:
   The endpoint is idempotent (backed by atomic PostgreSQL `UPDATE ... WHERE ..._notified_at IS NULL RETURNING`) and accepts `Authorization: Bearer <CRON_SECRET>` or `?secret=<CRON_SECRET>`. Choose one of the following:
   - **Option A — cron-job.org (1-minute resolution, free)**:
     Create a monitor calling `GET https://<your-domain>/api/cron/notifications` every **1 minute** with header `Authorization: Bearer <CRON_SECRET>` (or append `?secret=<CRON_SECRET>`).
   - **Option B — Supabase `pg_cron` + `pg_net` (1-minute resolution inside Postgres)**:
     Enable the `pg_cron` and `pg_net` extensions in Supabase and run:
     ```sql
     SELECT cron.schedule(
       'nss-pu-scheduled-notifications',
       '* * * * *',
       $$
       SELECT net.http_get(
         url := 'https://<your-domain>/api/cron/notifications',
         headers := jsonb_build_object('Authorization', 'Bearer <YOUR_CRON_SECRET>')
       );
       $$
     );
     ```
   - **Option C — GitHub Actions (`.github/workflows/push-notifications-cron.yml`, every 5 minutes)**:
     Add `CRON_SECRET` under GitHub Repository **Settings → Secrets and variables → Actions → Secrets** (and optionally set variable `NSS_PORTAL_URL`). Enable Actions in the repository to run on `*/5 * * * *` or trigger manually via **workflow_dispatch**.

---

## Real-Device Push Notification Verification Matrix

Because browser push providers (FCM / Apple Push) and background OS behaviors cannot be simulated purely in unit tests, verify end-to-end delivery on physical devices before closing rollout:

| Platform / Install Mode | Enable & Subscribe | Send Test Push | Event Goes Live (Admin) | Scheduled Event Opens While Closed (via Cron) |
|---|---|---|---|---|
| **Android Chrome** (Installed PWA, swiped closed) | Tap *Enable Push* in bell menu; allow OS permission | Notification arrives with app swiped away | High-urgency attendance alert arrives | Received within cron interval after opening time |
| **iPhone / iPad Safari** (iOS 16.4+ *Add to Home Screen* PWA) | Launch installed **NSS PU** icon; tap *Enable Push* | Notification arrives outside app | Alert banner & lock-screen delivery work | Alert arrives via APNs for that Home-Screen install |
| **Desktop Chrome** (Installed Desktop App, closed) | Click *Enable Push* in bell menu | Notification arrives from OS tray | Instant high-urgency alert arrives | Delivered via cron trigger while app window is closed |
