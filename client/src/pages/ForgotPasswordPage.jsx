import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import AlertBanner from '../components/ui/AlertBanner';

const INPUT_CLS =
  'w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]';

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
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden">
        <div className="bg-[#091442] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div>
            <span className="inline-block font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-200 mb-1.5">
              {step === 1 ? 'Step 1 of 2' : step === 2 ? 'Step 2 of 2' : 'Completed'}
            </span>
            <h1 className="text-lg font-bold text-white">Reset Account Password</h1>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-white" strokeWidth={1.5} />
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-4">
          <p className="text-xs sm:text-sm text-[#475569]">
            Receive a 6-digit verification OTP on your registered Pondicherry University NSS email address.
          </p>

          <AlertBanner type="error">{error}</AlertBanner>
          <AlertBanner type="success">{success}</AlertBanner>

          {step === 1 && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="resetEmail">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" strokeWidth={1.5} />
                  <input
                    id="resetEmail"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="Registered email"
                    className={`${INPUT_CLS} pl-10`}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
              >
                {loading ? 'Sending OTP...' : 'Send Reset OTP'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="otp">
                  6-Digit OTP
                </label>
                <input
                  id="otp"
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  required
                  placeholder="6-digit OTP"
                  className={`${INPUT_CLS} font-mono tabular-nums tracking-[0.2em] font-medium`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5" htmlFor="newPw">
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
                {loading ? 'Resetting...' : 'Verify OTP & Reset Password'}
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-3 pt-1">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-xs text-[#475569] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.5} />
                <span>Your credentials have been updated. Use your new password to sign in.</span>
              </div>
              <Link
                to="/login"
                className="block text-center w-full py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-semibold transition-colors duration-150"
              >
                Proceed to Login
              </Link>
            </div>
          )}

          <div className="pt-3 border-t border-[#E2E8F0] text-center text-xs">
            <Link to="/login" className="text-[#0F1F5C] font-semibold hover:underline">
              &larr; Back to Portal Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
