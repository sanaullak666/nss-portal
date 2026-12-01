# PU NSS Volunteer Management System — Phase Log

## Phase 0: Security Fixes, `/server` Restructure, Versioned Migrations
- **What changed**: Moved Express backend into `/server`, replaced `autoMigrate` with versioned migrations (`001`-`004`) tracked in `schema_migrations`, enforced startup env checks (`SESSION_SECRET`, `AADHAAR_ENCRYPTION_KEY`, DB vars), encrypted Aadhaar with AES-256-GCM + HMAC-SHA256 hash + last 4 digits, masked Aadhaar in UI/PDF/Excel, added magic-byte upload checks, added `volunteerLoginLimiter` & `qrCheckinLimiter`, removed stale SQL & tracked uploads, added `.env.example`.
- **New packages**: None.
- **How to test**: `npm run migrate`, `npm start`, verify `/`, `/api/ping`, `/track-registration`, `/admin/login`.

## Phase 1: API Layer and Public React Pages
- **What changed**:
  - Added `/api` JSON layer in `server/controllers/publicApiController.js` and `server/routes/publicApiRoutes.js`, sharing validation (`server/middleware/validationMiddleware.js`) and registration creation (`server/controllers/registrationController.js`) with EJS routes.
  - Added JSON error/404 handling for `/api/*` in `server/app.js` and static serving of `client/dist` assets.
  - Hardened tracking (`POST /api/track`) with two-step verification: initial lookup returns only `registration_id`, `unit_number`, and `status`; full details and PDF download unlock only after verifying Date of Birth or Registered Email.
  - Created React app in `/client` (Vite + React Router + Tailwind v4 + Axios + Lucide) with Vite proxy to Express and automatic CSRF token handling (`X-CSRF-Token`, `withCredentials: true`). Kept `csurf` so EJS and React API share the exact same CSRF cookie/header mechanism until Phase 9.
- **New endpoints**:
  - `GET /api/csrf-token`
  - `GET /api/constants`
  - `POST /api/register`
  - `GET /api/registration/:id`
  - `POST /api/track`
  - `GET /api/track/:registrationId/pdf`
- **New React pages**:
  - `/` & `/register` (`RegisterPage.jsx`)
  - `/success/:registrationId` (`SuccessPage.jsx`)
  - `/track-registration` (`TrackPage.jsx`)
  - `*` (`NotFoundPage.jsx`)
- **New npm packages (`/client`)**:
  - `react`, `react-dom`: UI framework
  - `react-router-dom`: Client-side routing
  - `axios`: HTTP client with `withCredentials` & CSRF interceptor
  - `lucide-react`: UI icons
  - `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite` (devDependencies): Build tooling & Tailwind CSS
- **How to test**: Run `npm start` and `npm run dev:client`, visit `http://localhost:5173/`, test registration form validation/closed notice, track status with two-step verification, and download PDF receipt.
