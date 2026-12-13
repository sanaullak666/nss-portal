import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PwaProvider } from './context/PwaContext';
import { ToastProvider } from './context/ToastContext';
import { PwaIosInstallModal } from './components/pwa/PwaInstallControl';
import { GuestOnlyRoute, ProtectedRoute } from './routes/ProtectedRoute';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import HomePage from './pages/HomePage';
import RegisterPage from './pages/RegisterPage';
import SuccessPage from './pages/SuccessPage';
import TrackPage from './pages/TrackPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ForbiddenPage from './pages/ForbiddenPage';
import NotFoundPage from './pages/NotFoundPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminOdPage from './pages/admin/AdminOdPage';
import CoordinatorsPage from './pages/admin/CoordinatorsPage';
import CoordinatorDashboardPage from './pages/coordinator/CoordinatorDashboardPage';
import VolunteerDashboardPage from './pages/volunteer/VolunteerDashboardPage';
import VolunteerOdPage from './pages/volunteer/VolunteerOdPage';
import ApplicantsPage from './pages/shared/ApplicantsPage';
import EventsManagePage from './pages/shared/EventsManagePage';
import VolunteerEventsPage from './pages/volunteer/VolunteerEventsPage';
import LiveEventAttendancePage from './pages/shared/LiveEventAttendancePage';
import VolunteerCheckinPage from './pages/volunteer/VolunteerCheckinPage';
import VerifyCertificatePage from './pages/VerifyCertificatePage';
import VolunteerCertificatesPage from './pages/volunteer/VolunteerCertificatesPage';
import CertificatesManagePage from './pages/shared/CertificatesManagePage';
import AnnouncementsPage from './pages/shared/AnnouncementsPage';
import AttendanceReportPage from './pages/shared/AttendanceReportPage';
import VolunteerProfilePage from './pages/volunteer/VolunteerProfilePage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <PwaProvider>
            <PwaIosInstallModal />
            <Routes>
              {/* Public Portal Website Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/success/:registrationId" element={<SuccessPage />} />
                <Route path="/track-registration" element={<TrackPage />} />
                <Route path="/verify/:code" element={<VerifyCertificatePage />} />
                <Route path="/login" element={<Navigate to="/volunteer/login" replace />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Forced / Voluntary Password Change */}
              <Route element={<ProtectedRoute allowMustChangePassword />}>
                <Route path="/change-password" element={<ChangePasswordPage />} />
              </Route>

              {/* Volunteer PWA (/volunteer/) */}
              <Route
                path="/volunteer/login"
                element={
                  <GuestOnlyRoute targetRole="volunteer">
                    <LoginPage portalRole="volunteer" />
                  </GuestOnlyRoute>
                }
              />
              <Route path="/volunteer/forgot-password" element={<ForgotPasswordPage />} />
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

              {/* Coordinator / Staff PWA (/coordinator/) */}
              <Route
                path="/coordinator/login"
                element={
                  <GuestOnlyRoute targetRole="coordinator">
                    <LoginPage portalRole="coordinator" />
                  </GuestOnlyRoute>
                }
              />
              <Route path="/coordinator/forgot-password" element={<ForgotPasswordPage />} />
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

              {/* Admin PWA (/admin/) — Secret login path not linked on public pages */}
              <Route
                path="/admin/pu-secret-login"
                element={
                  <GuestOnlyRoute targetRole="admin">
                    <LoginPage portalRole="admin" />
                  </GuestOnlyRoute>
                }
              />
              <Route path="/admin/forgot-password" element={<ForgotPasswordPage />} />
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

              <Route path="/403" element={<ForbiddenPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </PwaProvider>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
