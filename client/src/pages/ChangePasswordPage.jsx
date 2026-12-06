import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, LogOut } from 'lucide-react';
import api from '../api/client';
import { getHomePathForRole, useAuth } from '../context/AuthContext';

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
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_1px_2px_rgba(17,24,39,0.05)] border border-[#111827]/10 p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="w-11 h-11 mx-auto rounded-lg bg-[#ECEFF4] border border-[#111827]/10 text-[#0F1F5C] flex items-center justify-center mb-3">
            <KeyRound className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <h1 className="text-xl font-semibold text-[#111827]">
            {user?.mustChangePassword ? 'Password Change Required' : 'Change Password'}
          </h1>
          <p className="text-xs text-[#6B7487] mt-1">
            {user?.mustChangePassword
              ? 'Set a personal password before accessing your dashboard'
              : 'Update your account password'}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.5} />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="curPw">
              Current / Temporary Password
            </label>
            <input
              id="curPw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="newPw">
              New Password (min 8 chars, upper, lower, digit)
            </label>
            <input
              id="newPw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="confPw">
              Confirm New Password
            </label>
            <input
              id="confPw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium cursor-pointer transition-colors duration-150"
          >
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between text-xs pt-4 border-t border-[#111827]/10">
          {!user?.mustChangePassword ? (
            <button
              type="button"
              onClick={() => navigate(getHomePathForRole(user?.role))}
              className="font-medium text-[#0F1F5C] hover:underline cursor-pointer"
            >
              Back to Dashboard
            </button>
          ) : (
            <span className="text-[#6B7487]">Required on first login</span>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 font-medium text-[#B91C1C] hover:underline cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} /> Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
