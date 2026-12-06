import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react';
import api from '../api/client';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setSuccess(res.data?.message || 'OTP sent to your email.');
      setStep(2);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        email: email.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword
      });
      setSuccess(res.data?.message || 'Password reset successfully!');
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-6 sm:p-8">
        <h1 className="text-xl font-bold text-[#0F172A] text-center">Reset Password</h1>
        <p className="text-xs text-[#64748B] text-center mt-1 mb-6">
          Receive a 6-digit OTP on your registered email address
        </p>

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

        {step === 1 && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="resetEmail">
                Registered Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B7487] absolute left-3 top-3" strokeWidth={1.5} />
                <input
                  id="resetEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="Registered email"
                  className="w-full rounded-lg border border-[#111827]/15 pl-9 pr-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium cursor-pointer transition-colors duration-150"
            >
              {loading ? 'Sending OTP...' : 'Send Reset OTP'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="otp">
                6-Digit OTP
              </label>
              <input
                id="otp"
                type="text"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                required
                className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm font-mono tabular-nums tracking-[0.2em] font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="newPw">
                New Password
              </label>
              <input
                id="newPw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Min 8 chars, upper, lower, number"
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
              {loading ? 'Resetting...' : 'Verify OTP & Reset Password'}
            </button>
          </form>
        )}

        {step === 3 && (
          <Link
            to="/login"
            className="block text-center w-full py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium transition-colors duration-150"
          >
            Proceed to Login
          </Link>
        )}

        <div className="mt-5 text-center text-xs">
          <Link to="/login" className="text-[#0F1F5C] font-medium hover:underline">
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
