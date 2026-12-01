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

## Phase 2: Unified Users, Auth and Role Framework
- **What changed**:
  - Added Migration `005_users_table.sql` creating `users` (`admin`/`coordinator`/`volunteer`) and copying existing `admins` rows into `users` without modifying `admins`.
  - Added `server/models/userModel.js` and updated `server/models/adminModel.js` so legacy EJS routes and React API share `users` and `admin_otps`.
  - Added `requireAuth`, `mustChangePasswordGuard`, `requireRole`, and `scopeToUnit` middleware in `server/middleware/authMiddleware.js`.
  - Added `/api/auth` (`server/controllers/apiAuthController.js`, `server/routes/apiAuthRoutes.js`) with 2FA OTP login for admin/coordinator, direct login for volunteers, 5-min trusted device, idle timeout, forced password change, and OTP password reset.
  - Added `/api/admin/coordinators` (`server/controllers/coordinatorAdminController.js`, `server/routes/coordinatorAdminRoutes.js`) for admin management of unit-scoped coordinators.
  - Built React `AuthContext`, `ProtectedRoute`, `GuestOnlyRoute`, `DashboardLayout` (responsive sidebar per role), `LoginPage` (with OTP step), `ForgotPasswordPage`, `ChangePasswordPage`, `ForbiddenPage`, `CoordinatorsPage`, and initial role dashboards.
- **New endpoints**:
  - `POST /api/auth/login`, `POST /api/auth/volunteer-login`, `POST /api/auth/verify-login-otp`, `POST /api/auth/resend-login-otp`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
  - `GET /api/admin/coordinators`, `POST /api/admin/coordinators`, `PATCH /api/admin/coordinators/:id/status`, `POST /api/admin/coordinators/:id/reset-password`
- **New React pages**: `/login`, `/forgot-password`, `/change-password`, `/403`, `/admin/coordinators`, `/admin/dashboard`, `/coordinator/dashboard`, `/volunteer/dashboard`.
- **New packages**: None.
- **How to test**: Run `npm run migrate`, `npm start`, `npm run dev:client`, log in at `http://localhost:5173/login`, create a coordinator at `/admin/coordinators`, and verify role redirects & forced password change.
