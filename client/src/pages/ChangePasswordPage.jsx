import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, Lock, LogOut } from 'lucide-react';
import api from '../api/client';
import { getHomePathForRole, getLoginPathForRole, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AlertBanner from '../components/ui/AlertBanner';
import FloatingInput from '../components/ui/FloatingInput';

export default function ChangePasswordPage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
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
      toast.success('Your account password has been updated.', 'Password Changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        navigate(getHomePathForRole(res.data?.user?.role || user?.role), { replace: true });
      }, 900);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update password.';
      setError(msg);
      toast.error(msg, 'Update Failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    const loginDest = getLoginPathForRole(user?.role);
    await logout();
    navigate(loginDest, { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden">
        <div className="bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div>
            <span className="inline-block font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white mb-1.5">
              Account Security
            </span>
            <h1 className="text-lg font-bold text-white">
              {user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-white" strokeWidth={1.6} />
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
            <FloatingInput
              id="curPw"
              name="current_password"
              type="password"
              label="Current / Temporary Password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              icon={Lock}
              required
            />

            <FloatingInput
              id="newPw"
              name="new_password"
              type="password"
              label="New Password"
              helperText="Min 8 chars · uppercase, lowercase, digit"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              icon={Lock}
              minLength={8}
              required
            />

            <FloatingInput
              id="confPw"
              name="confirm_password"
              type="password"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              icon={Lock}
              minLength={8}
              required
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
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
