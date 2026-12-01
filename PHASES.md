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

## Phase 3: Applicant Review and Selection in React
- **What changed**:
  - Added Migration `006_volunteers_table.sql` (`volunteers` table with `user_id`, `registration_id` FK, unit/dept/year, `total_hours`, `status`, `credentials_email_sent`).
  - Added `server/models/volunteerModel.js` and updated `server/models/registrationModel.js` with server-side unit scoping, volunteer join, and leadership filter.
  - Updated `server/utils/emailService.js` to extend selection approval email with Volunteer Portal login URL & temporary password, and added `sendRejectionEmail` reusing the same nodemailer transport.
  - Added `server/controllers/applicantsController.js`, `server/routes/applicantsRoutes.js`, and `server/routes/portalSettingsRoutes.js`:
    - Transactional `Selected` transition creates `users` (`volunteer`, `must_change_password = TRUE`) + `volunteers` row in one DB transaction, prevents duplicate accounts, blocks post-selection status changes unless admin confirms, and handles email failures gracefully with `POST /api/applicants/:id/resend-credentials`.
    - Single & bulk status updates, unit-scoped view/edit, admin-only delete, PDF/certificate download, Excel exports (`all`/`selected`/`rejected`/`active`), and portal open/close toggle.
  - Built React `client/src/pages/shared/ApplicantsPage.jsx` for `/admin/applicants` and `/coordinator/applicants`.
- **New endpoints**:
  - `GET /api/applicants`, `GET /api/applicants/:id`, `PUT /api/applicants/:id`, `DELETE /api/applicants/:id`, `POST /api/applicants/:id/status`, `POST /api/applicants/bulk-status`, `POST /api/applicants/:id/resend-credentials`, `GET /api/applicants/:id/pdf`, `GET /api/applicants/:id/certificate`, `GET /api/applicants/export/excel`
  - `GET /api/portal-settings`, `PATCH /api/portal-settings/registrations`
- **New React pages**: `/admin/applicants`, `/coordinator/applicants` (`ApplicantsPage.jsx`).
- **New packages**: None.
- **How to test**: Run `npm run migrate`, `npm start`, `npm run dev:client`, log in as admin or unit coordinator, filter/select/reject applicants (single & bulk), verify volunteer account creation & Excel exports.

## Phase 4: Events and Sign-up
- **What changed**:
  - Added Migration `007_events_and_signups.sql` creating `events` (with server-generated `qr_secret`, `hours_credit > 0`, nullable `unit_number` for all-unit events, and status lifecycle `draft/open/live/closed/cancelled`) and `event_signups`.
  - Added `server/models/eventModel.js`, `server/controllers/eventsController.js`, `server/routes/eventsRoutes.js`, and `server/routes/volunteerEventsRoutes.js` enforcing `end_time > start_time`, positive `hours_credit`, unit scoping for coordinators, and blocking signups for closed/past events.
  - Built React pages `client/src/pages/shared/EventsManagePage.jsx` (CRUD, status toggle, single & bulk signup approval/rejection) and `client/src/pages/volunteer/VolunteerEventsPage.jsx` (browse own-unit + all-unit events, sign up, cancel).
- **New endpoints**:
  - `GET/POST /api/events`, `PUT/DELETE /api/events/:id`, `PATCH /api/events/:id/status`, `GET /api/events/:id/signups`, `PATCH /api/events/:id/signups/:signupId`, `POST /api/events/:id/signups/bulk`
  - `GET /api/volunteer/events`, `POST/DELETE /api/volunteer/events/:id/signup`
- **New React pages**: `/admin/events`, `/coordinator/events`, `/volunteer/events`.
- **New packages**: None.
- **How to test**: Run `npm run migrate`, create an open event as coordinator/admin, sign up as volunteer, approve signup as coordinator.

## Phase 5: QR Attendance and Hours
- **What changed**:
  - Added Migration `008_attendance_table.sql` creating `attendance` with `unique(event_id, volunteer_id)`, `method` (`qr`/`manual`), `verified`, and `verified_by`.
  - Added stateless HMAC-SHA256 60-second rotating token & 6-digit code helper (`server/utils/qrToken.js`, accepting current and previous window; zero server timers).
  - Added `server/controllers/attendanceController.js`, `server/routes/attendanceRoutes.js` (protected with `qrCheckinLimiter`), event attendance routes in `server/routes/eventsRoutes.js`, and `exportEventAttendanceToExcel` in `server/utils/excelExporter.js`.
  - Verified attendance credits `hours_credit` to `volunteers.total_hours` inside a `FOR UPDATE` transaction (preventing double-counting) and unverifying deducts it.
  - Built React pages `client/src/pages/shared/LiveEventAttendancePage.jsx` and `client/src/pages/volunteer/VolunteerCheckinPage.jsx` (using `html5-qrcode` camera scanner + 6-digit manual code).
- **New endpoints**:
  - `GET /api/events/:id/live-token`, `GET /api/events/:id/attendance`, `GET /api/events/:id/attendance/export`, `POST /api/events/:id/attendance/manual`, `PATCH /api/events/:id/attendance/:attendanceId/verify`
  - `POST /api/attendance/checkin`, `GET /api/attendance/my`
- **New React pages**: `/admin/events/:id/live`, `/coordinator/events/:id/live`, `/volunteer/checkin`.
- **New npm packages**:
  - Root: `qrcode` (server-side QR image data URL / buffer generation for live attendance & certificates)
  - `/client`: `html5-qrcode` (in-browser camera QR scanning for volunteer check-in)
- **How to test**: Run `npm run migrate`, set an event to `live`, open Live Attendance as coordinator, check in as an approved volunteer using the QR or 6-digit code, verify attendance, and confirm `total_hours` increases.

## Phase 6: Certificates & Public Verification
- **What changed**:
  - Added Migration `009_certificates_and_required_hours.sql` (`certificates` table with partial unique indexes preventing duplicate event/completion certs, plus `required_hours` = `120` in `portal_settings`).
  - Added `server/utils/certificatePdfGenerator.js` generating branded A4 landscape PDFKit certificates with embedded verification QR code on demand.
  - Added `sendCertificateEmail` to `server/utils/emailService.js` reusing existing nodemailer transport.
  - Added `server/controllers/certificatesController.js` & `server/routes/certificatesRoutes.js` with volunteer claim/download, bulk coordinator/admin issuance & batched emailing, admin `required_hours` setting, and public `GET /api/verify/:code` (no PII leaked).
  - Built React pages `VerifyCertificatePage.jsx` (`/verify/:code`), `VolunteerCertificatesPage.jsx` (`/volunteer/certificates`), and `CertificatesManagePage.jsx` (`/admin/certificates`, `/coordinator/certificates`).
- **New endpoints**:
  - `GET /api/verify/:code`, `PATCH /api/portal-settings/required-hours`
  - `GET /api/certificates/my`, `POST /api/certificates/claim/event/:eventId`, `POST /api/certificates/claim/completion`
  - `GET /api/certificates/manage`, `POST /api/certificates/issue/event/:eventId`, `POST /api/certificates/issue/completion`, `POST /api/certificates/:id/email`, `GET /api/certificates/:id/download`
- **New React pages**: `/verify/:code`, `/volunteer/certificates`, `/admin/certificates`, `/coordinator/certificates`.
- **New packages**: None (reused `pdfkit` and `qrcode`).
- **How to test**: Run `npm run migrate`, mark attendance verified, claim/bulk-issue an event or completion certificate, download PDF, and open `/verify/<code>`.

## Phase 7: Dashboards, Announcements, Exports & Volunteer Profile
- **What changed**:
  - Added Migration `010_announcements_table.sql` (`announcements` with `sent_count`, `failed_count`, nullable `unit_number`).
  - Added `sendAnnouncementEmail` in `server/utils/emailService.js` and `exportVolunteerHoursToExcel` / `exportUnitReportToExcel` in `server/utils/excelExporter.js`.
  - Added `server/controllers/dashboardController.js` (`getAdminDashboard`, `getCoordinatorDashboard`, `getVolunteerDashboard`, `exportVolunteerHours`, `exportUnitReport`), `server/controllers/announcementsController.js` (batched email sending + >400 daily Gmail limit warning), and `server/controllers/volunteerProfileController.js` (masked Aadhaar, editable contact/preferences).
  - Built React `AnalyticsCharts.jsx` (Recharts BarChart & PieChart), upgraded `AdminDashboardPage.jsx`, `CoordinatorDashboardPage.jsx`, `VolunteerDashboardPage.jsx`, and added `AnnouncementsPage.jsx` & `VolunteerProfilePage.jsx`.
- **New endpoints**:
  - `GET /api/dashboard/admin`, `GET /api/dashboard/coordinator`, `GET /api/dashboard/volunteer`
  - `GET /api/announcements`, `GET /api/announcements/recipients-count`, `POST /api/announcements`
  - `GET /api/exports/volunteer-hours`, `GET /api/exports/unit-report`
  - `GET/PUT /api/volunteer/profile`
- **New React pages**: `/admin/announcements`, `/coordinator/announcements`, `/volunteer/profile` (plus upgraded dashboards).
- **New npm packages**:
  - `/client`: `recharts` (analytics charts on Admin & Coordinator dashboards)
- **How to test**: Run `npm run migrate`, view Recharts dashboards across roles, publish an announcement, export volunteer hours / unit report Excel, and edit volunteer profile.

## Phase 8: Smart Event Recommendations
- **What changed**:
  - Added `server/controllers/recommendationsController.js` and `server/routes/recommendationsRoutes.js` (`GET /api/volunteer/recommendations`) ranking open upcoming events using transparent deterministic scoring (unit match, department/skills overlap, media interest/roles, leadership interest, past verified attendance continuity, and hours progress toward goal) with "why recommended" explanations.
  - Integrated recommendations into `VolunteerDashboardPage.jsx` and `VolunteerEventsPage.jsx` (implemented in Phase 4/7).
- **New endpoints**: `GET /api/volunteer/recommendations`.
- **New packages**: None.
- **How to test**: Log in as a volunteer with media/leadership interests and view recommended events on `/volunteer/dashboard` and `/volunteer/events`.

## Phase 9: Cleanup and Release
- **EJS to React Parity Checklist**:
  - `views/index.ejs` -> `/`, `/register` (`client/src/pages/RegisterPage.jsx`)
  - `views/success.ejs` -> `/success/:registrationId` (`client/src/pages/SuccessPage.jsx`)
  - `views/track-registration.ejs` -> `/track-registration` (`client/src/pages/TrackPage.jsx`)
  - `views/admin/login.ejs` & `verify-login-otp.ejs` -> `/login` (`client/src/pages/LoginPage.jsx`)
  - `views/admin/forgot-password.ejs` & `verify-otp.ejs` -> `/forgot-password` (`client/src/pages/ForgotPasswordPage.jsx`)
  - `views/admin/change-password.ejs` -> `/change-password` (`client/src/pages/ChangePasswordPage.jsx`)
  - `views/admin/dashboard.ejs` -> `/admin/dashboard` (`client/src/pages/admin/AdminDashboardPage.jsx`)
  - `views/admin/registrations.ejs`, `registration-view.ejs`, `registration-edit.ejs`, `selection.ejs` -> `/admin/applicants` & `/coordinator/applicants` (`client/src/pages/shared/ApplicantsPage.jsx`)
  - `views/403.ejs` -> `/403` (`client/src/pages/ForbiddenPage.jsx`)
  - `views/404.ejs` -> `*` (`client/src/pages/NotFoundPage.jsx`)
- **What changed**:
  - Removed all EJS `views/`, legacy `public/css/` & `public/js/`, and legacy EJS controllers/routes (`adminController.js`, `authController.js`, `trackingController.js`, `adminRoutes.js`, `authRoutes.js`, `registrationRoutes.js`).
  - Uninstalled `ejs` and deprecated `csurf`; switched CSRF protection in `server/middleware/csrfMiddleware.js` to `csrf-csrf` (`doubleCsrf`) using `GET /api/csrf-token` and `X-CSRF-Token`.
  - Enabled production SPA fallback in `server/app.js` serving `client/dist` for all non-`/api` routes, finalized `vercel.json` + `vercel-build`, updated `.env.example`, and wrote `README.md`.
- **New npm packages**: `csrf-csrf` (replaces deprecated `csurf`). Removed `ejs` and `csurf`.
- **How to test**: `npm run migrate`, `npm run build`, `npm start`, verify SPA at `http://localhost:3000/` and full volunteer lifecycle.
