import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { PwaProvider } from './context/PwaContext';
import { PwaIosInstallModal } from './components/pwa/PwaInstallControl';
import { useIsMobile } from './components/ui/OverlayPortal';
import LoadingIndicator from './components/ui/LoadingIndicator';
import { GuestOnlyRoute, ProtectedRoute } from './routes/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import ForbiddenPage from './pages/ForbiddenPage';

const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const SuccessPage = lazy(() => import('./pages/SuccessPage'));
const TrackPage = lazy(() => import('./pages/TrackPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminOdPage = lazy(() => import('./pages/admin/AdminOdPage'));
const CoordinatorsPage = lazy(() => import('./pages/admin/CoordinatorsPage'));
const CoordinatorDashboardPage = lazy(() => import('./pages/coordinator/CoordinatorDashboardPage'));
const VolunteerDashboardPage = lazy(() => import('./pages/volunteer/VolunteerDashboardPage'));
const VolunteerOdPage = lazy(() => import('./pages/volunteer/VolunteerOdPage'));
const ApplicantsPage = lazy(() => import('./pages/shared/ApplicantsPage'));
const EventsManagePage = lazy(() => import('./pages/shared/EventsManagePage'));
const VolunteerEventsPage = lazy(() => import('./pages/volunteer/VolunteerEventsPage'));
const LiveEventAttendancePage = lazy(() => import('./pages/shared/LiveEventAttendancePage'));
const VolunteerCheckinPage = lazy(() => import('./pages/volunteer/VolunteerCheckinPage'));
const VerifyCertificatePage = lazy(() => import('./pages/VerifyCertificatePage'));
const VerifyVolunteerPage = lazy(() => import('./pages/VerifyVolunteerPage'));
const VolunteerCertificatesPage = lazy(() => import('./pages/volunteer/VolunteerCertificatesPage'));
const CertificatesManagePage = lazy(() => import('./pages/shared/CertificatesManagePage'));
const AnnouncementsPage = lazy(() => import('./pages/shared/AnnouncementsPage'));
const AttendanceReportPage = lazy(() => import('./pages/shared/AttendanceReportPage'));
const VolunteerProfilePage = lazy(() => import('./pages/volunteer/VolunteerProfilePage'));

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <LoadingIndicator label="Loading page..." size="lg" />
    </div>
  );
}

export default function App() {
  const isMobile = useIsMobile();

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
            </NotificationProvider>
          </PwaProvider>
        </BrowserRouter>
      </AuthProvider>
  );
}
