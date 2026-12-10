import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import api from '../api/client';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import AlertBanner from '../components/ui/AlertBanner';

const INPUT_CLS =
  'w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]';

export default function ChangePasswordPage() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword
      });
      if (res.data?.user) {
        setUser(res.data.user);
      }
      setSuccess('Password updated successfully! Redirecting to your dashboard...');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        navigate(getHomePathForRole(res.data?.user?.role || user?.role), { replace: true });
      }, 900);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden">
        <div className="bg-[#091442] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div>
            <span className="inline-block font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 mb-1.5">
              Account Security
            </span>
            <h1 className="text-lg font-bold text-white">
              {user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-white" strokeWidth={1.5} />
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-4">
          <p className="text-xs sm:text-sm text-[#475569]">
            {user?.mustChangePassword
              ? 'Please set a personal password before accessing your Pondicherry University NSS dashboard.'
              : 'Update your account password using your existing credentials.'}
          </p>

          <AlertBanner type="error">{error}</AlertBanner>
          <AlertBanner type="success">{success}</AlertBanner>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="curPw">
                Current / Temporary Password
              </label>
              <input
                id="curPw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="newPw">
                New Password (min 8 chars, upper, lower, digit)
              </label>
              <input
                id="newPw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="confPw">
                Confirm New Password
              </label>
              <input
                id="confPw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className={INPUT_CLS}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
            {!user?.mustChangePassword ? (
              <button
                type="button"
                onClick={() => navigate(getHomePathForRole(user?.role))}
                className="font-semibold text-[#0F1F5C] hover:underline cursor-pointer"
              >
                &larr; Back to Dashboard
              </button>
            ) : (
              <span className="text-[#64748B]">Required on first login</span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 font-semibold text-[#C81E2B] hover:underline cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
