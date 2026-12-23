import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import { getRoleDisplayLabel } from '../utils/pwa';
import { Button } from '@/components/ui/button';

export default function ForbiddenPage({ expectedRole = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);

  const backPath = user ? getHomePathForRole(user.role) : '/';

  const handleSwitchAccount = async () => {
    setSwitching(true);
    try {
      await logout();
    } finally {
      setSwitching(false);
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-7 sm:p-8 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-[#0F172A]">403 &mdash; Access Denied</h1>
        <p className="text-[15px] text-[#475569] mt-2 mb-6 leading-relaxed">
          {expectedRole && user
            ? `You are signed in as "${getRoleDisplayLabel(user.role)}". This section requires ${getRoleDisplayLabel(expectedRole)} access.`
            : 'You do not have permission to access this page with your current role.'}
        </p>
        <div className="flex flex-col gap-2.5">
          <Button asChild variant="primary" size="md" className="gap-2">
            <Link to={backPath}>
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              {user ? 'Return to My Dashboard' : 'Return to Home'}
            </Link>
          </Button>
          {user && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={switching}
              onClick={handleSwitchAccount}
              className="gap-2"
            >
              {!switching && <LogOut className="w-4 h-4 text-[#991B1B]" strokeWidth={1.5} />}
              {switching ? 'Signing out...' : 'Sign Out & Switch Account'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
