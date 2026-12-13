import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getHomePathForRole, getLoginPathForRole, useAuth } from '../context/AuthContext';
import LoadingIndicator from '../components/ui/LoadingIndicator';
import ForbiddenPage from '../pages/ForbiddenPage';

export function ProtectedRoute({ allowedRoles, allowMustChangePassword = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <LoadingIndicator label="Verifying portal session..." size="lg" />
      </div>
    );
  }

  if (!user) {
    const targetRole = allowedRoles && allowedRoles.length === 1 ? allowedRoles[0] : 'volunteer';
    return <Navigate to={getLoginPathForRole(targetRole)} state={{ from: location }} replace />;
  }

  if (user.mustChangePassword && !allowMustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <ForbiddenPage expectedRole={allowedRoles[0]} />;
  }

  return <Outlet />;
}

export function GuestOnlyRoute({ children, targetRole = null }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <LoadingIndicator label="Checking session..." size="lg" />
      </div>
    );
  }
  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    if (targetRole && user.role !== targetRole) {
      return <ForbiddenPage expectedRole={targetRole} />;
    }
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }
  return children;
}
