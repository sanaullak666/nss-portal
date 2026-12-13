import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { KeyRound, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { getPwaConfig, getPwaKeyFromPath } from '../utils/pwa';
import AlertBanner from '../components/ui/AlertBanner';
import FloatingInput from '../components/ui/FloatingInput';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const location = useLocation();
  const pwaCfg = getPwaConfig(getPwaKeyFromPath(location.pathname));
  const loginBackPath = pwaCfg?.loginPath || '/volunteer/login';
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
      const msg = res.data?.message || 'OTP sent to your email.';
      setSuccess(msg);
      toast.info(msg, 'Reset Code Sent');
      setStep(2);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to send OTP.';
      setError(msg);
      toast.error(msg, 'Request Failed');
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
      const msg = res.data?.message || 'Password reset successfully!';
      setSuccess(msg);
      toast.success(msg, 'Password Updated');
      setStep(3);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to reset password.';
      setError(msg);
      toast.error(msg, 'Reset Failed');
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
              <FloatingInput
                id="resetEmail"
                name="email"
                type="email"
                label="Registered Email Address"
                placeholder="Enter your registered email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                icon={Mail}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Sending OTP...' : 'Send Reset OTP'}
              </button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleReset} className="space-y-4">
              <FloatingInput
                id="otp"
                name="otp_code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                label="Verification OTP"
                hint="6 digits"
                placeholder="Enter 6-digit OTP"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                icon={KeyRound}
                inputClassName="font-mono tabular-nums tracking-[0.2em] font-semibold"
                required
              />
              <FloatingInput
                id="newPw"
                name="new_password"
                type="password"
                label="New Password"
                placeholder="Min 8 chars, upper, lower, number"
                helperText="Min 8 characters with uppercase, lowercase, and a number"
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
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                icon={Lock}
                minLength={8}
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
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
                to={loginBackPath}
                className="flex items-center justify-center w-full min-h-[50px] py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors duration-150"
              >
                Proceed to Login
              </Link>
            </div>
          )}

          <div className="pt-3 border-t border-[#E2E8F0] text-center text-xs">
            <Link to={loginBackPath} className="text-[#0F1F5C] font-semibold hover:underline">
              &larr; Back to {pwaCfg ? pwaCfg.appName : 'Volunteer'} Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
