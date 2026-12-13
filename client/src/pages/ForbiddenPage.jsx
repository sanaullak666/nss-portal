import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { getHomePathForRole, getLoginPathForRole, useAuth } from '../context/AuthContext';
import { getPwaConfig } from '../utils/pwa';

export default function ForbiddenPage({ expectedRole = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);

  const backPath = user ? getHomePathForRole(user.role) : '/';
  const expectedApp = expectedRole ? getPwaConfig(expectedRole) : null;

  const handleSwitchAccount = async () => {
    setSwitching(true);
    try {
      await logout();
    } finally {
      setSwitching(false);
      navigate(expectedApp ? expectedApp.loginPath : getLoginPathForRole('volunteer'), { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-7 sm:p-8 text-center">
        <div className="w-12 h-12 mx-auto rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h1 className="text-2xl font-bold text-[#0F172A]">403 &mdash; Access Denied</h1>
        <p className="text-sm text-[#475569] mt-2 mb-6 leading-relaxed">
          {expectedApp && user
            ? `You are signed in as "${user.role}". Only ${expectedApp.roleLabel} accounts are allowed inside ${expectedApp.appName}.`
            : 'You do not have permission to access this application with your current role.'}
        </p>
        <div className="flex flex-col gap-2.5">
          <Link
            to={backPath}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-semibold transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            {user ? 'Open My App Dashboard' : 'Return to Public Portal'}
          </Link>
          {user && (
            <button
              type="button"
              disabled={switching}
              onClick={handleSwitchAccount}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-[#172033] text-sm font-semibold cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4 text-[#991B1B]" strokeWidth={1.5} />
              {switching
                ? 'Signing out...'
                : expectedApp
                ? `Sign Out & Sign In to ${expectedApp.shortName}`
                : 'Sign Out & Switch Account'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
