import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { PwaProvider } from './context/PwaContext';
import { PwaIosInstallModal } from './components/pwa/PwaInstallControl';
import { useIsMobile } from './components/ui/OverlayPortal';
import LoadingIndicator from './components/ui/LoadingIndicator';
import RouteErrorBoundary, {
  isChunkLoadError,
  reloadOnceForChunkUpdate
} from './components/ui/RouteErrorBoundary';
import { GuestOnlyRoute, ProtectedRoute } from './routes/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import ForbiddenPage from './pages/ForbiddenPage';

function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch((err) => {
      if (isChunkLoadError(err) && reloadOnceForChunkUpdate()) {
        return new Promise(() => {});
      }
      throw err;
    })
  );
}

const DashboardLayout = lazyWithRetry(() => import('./layouts/DashboardLayout'));
const RegisterPage = lazyWithRetry(() => import('./pages/RegisterPage'));
const SuccessPage = lazyWithRetry(() => import('./pages/SuccessPage'));
const TrackPage = lazyWithRetry(() => import('./pages/TrackPage'));
const ForgotPasswordPage = lazyWithRetry(() => import('./pages/ForgotPasswordPage'));
const ChangePasswordPage = lazyWithRetry(() => import('./pages/ChangePasswordPage'));
const NotFoundPage = lazyWithRetry(() => import('./pages/NotFoundPage'));
const AdminDashboardPage = lazyWithRetry(() => import('./pages/admin/AdminDashboardPage'));
const AdminOdPage = lazyWithRetry(() => import('./pages/admin/AdminOdPage'));
const CoordinatorsPage = lazyWithRetry(() => import('./pages/admin/CoordinatorsPage'));
const CoordinatorDashboardPage = lazyWithRetry(() => import('./pages/coordinator/CoordinatorDashboardPage'));
const VolunteerDashboardPage = lazyWithRetry(() => import('./pages/volunteer/VolunteerDashboardPage'));
const VolunteerOdPage = lazyWithRetry(() => import('./pages/volunteer/VolunteerOdPage'));
const ApplicantsPage = lazyWithRetry(() => import('./pages/shared/ApplicantsPage'));
const VolunteersPage = lazyWithRetry(() => import('./pages/shared/VolunteersPage'));
const EventsManagePage = lazyWithRetry(() => import('./pages/shared/EventsManagePage'));
const VolunteerEventsPage = lazyWithRetry(() => import('./pages/volunteer/VolunteerEventsPage'));
const LiveEventAttendancePage = lazyWithRetry(() => import('./pages/shared/LiveEventAttendancePage'));
const VolunteerCheckinPage = lazyWithRetry(() => import('./pages/volunteer/VolunteerCheckinPage'));
const VerifyCertificatePage = lazyWithRetry(() => import('./pages/VerifyCertificatePage'));
const VerifyVolunteerPage = lazyWithRetry(() => import('./pages/VerifyVolunteerPage'));
const VolunteerCertificatesPage = lazyWithRetry(() => import('./pages/volunteer/VolunteerCertificatesPage'));
const CertificatesManagePage = lazyWithRetry(() => import('./pages/shared/CertificatesManagePage'));
const AnnouncementsPage = lazyWithRetry(() => import('./pages/shared/AnnouncementsPage'));
const AttendanceReportPage = lazyWithRetry(() => import('./pages/shared/AttendanceReportPage'));
const VolunteerProfilePage = lazyWithRetry(() => import('./pages/volunteer/VolunteerProfilePage'));

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <LoadingIndicator label="Loading page..." size="lg" />
    </div>
  );
}

function AppRoutes() {
  const location = useLocation();

  return (
    <RouteErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Public Website & Unified Portal Login */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/success/:registrationId" element={<SuccessPage />} />
            <Route path="/track-registration" element={<TrackPage />} />
            <Route path="/verify/:code" element={<VerifyCertificatePage />} />
            <Route path="/verify-volunteer/:regCode" element={<VerifyVolunteerPage />} />
            <Route
              path="/login"
              element={
                <GuestOnlyRoute>
                  <LoginPage />
                </GuestOnlyRoute>
              }
            />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />
            <Route path="/admin/pu-secret-login" element={<Navigate to="/login" replace />} />
            <Route path="/coordinator/login" element={<Navigate to="/login" replace />} />
            <Route path="/volunteer/login" element={<Navigate to="/login" replace />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Forced / Voluntary Password Change */}
          <Route element={<ProtectedRoute allowMustChangePassword />}>
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Route>

          {/* Admin Routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
              <Route path="/admin/coordinators" element={<CoordinatorsPage />} />
              <Route path="/admin/applicants" element={<ApplicantsPage />} />
              <Route path="/admin/volunteers" element={<VolunteersPage />} />
              <Route path="/admin/events" element={<EventsManagePage />} />
              <Route path="/admin/events/:id/live" element={<LiveEventAttendancePage />} />
              <Route path="/admin/attendance-report" element={<AttendanceReportPage />} />
              <Route path="/admin/od" element={<AdminOdPage />} />
              <Route path="/admin/certificates" element={<CertificatesManagePage />} />
              <Route path="/admin/announcements" element={<AnnouncementsPage />} />
            </Route>
          </Route>

          {/* Unit Leader (Coordinator) Routes */}
          <Route element={<ProtectedRoute allowedRoles={['coordinator']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/coordinator" element={<Navigate to="/coordinator/dashboard" replace />} />
              <Route path="/coordinator/dashboard" element={<CoordinatorDashboardPage />} />
              <Route path="/coordinator/applicants" element={<ApplicantsPage />} />
              <Route path="/coordinator/volunteers" element={<VolunteersPage />} />
              <Route path="/coordinator/events" element={<EventsManagePage />} />
              <Route path="/coordinator/events/:id/live" element={<LiveEventAttendancePage />} />
              <Route path="/coordinator/attendance-report" element={<AttendanceReportPage />} />
              <Route path="/coordinator/certificates" element={<CertificatesManagePage />} />
              <Route path="/coordinator/announcements" element={<AnnouncementsPage />} />
            </Route>
          </Route>

          {/* Volunteer Routes */}
          <Route element={<ProtectedRoute allowedRoles={['volunteer']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/volunteer" element={<Navigate to="/volunteer/dashboard" replace />} />
              <Route path="/volunteer/dashboard" element={<VolunteerDashboardPage />} />
              <Route path="/volunteer/events" element={<VolunteerEventsPage />} />
              <Route path="/volunteer/checkin" element={<VolunteerCheckinPage />} />
              <Route path="/volunteer/attendance-report" element={<AttendanceReportPage />} />
              <Route path="/volunteer/od" element={<VolunteerOdPage />} />
              <Route path="/volunteer/certificates" element={<VolunteerCertificatesPage />} />
              <Route path="/volunteer/profile" element={<VolunteerProfilePage />} />
            </Route>
          </Route>

          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  );
}

export default function App() {
  const isMobile = useIsMobile();

  useEffect(() => {
    const onPreloadError = (event) => {
      if (reloadOnceForChunkUpdate()) {
        event.preventDefault();
      }
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    return () => window.removeEventListener('vite:preloadError', onPreloadError);
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <PwaProvider>
          <NotificationProvider>
            <Toaster
              position={isMobile ? 'bottom-center' : 'bottom-right'}
              closeButton={false}
              visibleToasts={3}
              expand={false}
              gap={8}
              toastOptions={{
                duration: 3000,
                className: 'nss-sonner-toast'
              }}
            />
            <PwaIosInstallModal />
            <AppRoutes />
            </NotificationProvider>
          </PwaProvider>
        </BrowserRouter>
      </AuthProvider>
  );
}
