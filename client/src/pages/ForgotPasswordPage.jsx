import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import notify from '../lib/toast';
import AlertBanner from '../components/ui/AlertBanner';
import AnimatedOtpInput from '../components/ui/AnimatedOtpInput';
import FloatingInput from '../components/ui/FloatingInput';
import { Button } from '@/components/ui/button';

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
      await api.post('/auth/forgot-password', { email: email.trim() });
      notify.info(`Code sent to ${email.trim()}`, { id: 'reset-otp-sent' });
      setStep(2);
    } catch (err) {
      const msg = err.response?.data?.error || 'Something went wrong. Try again.';
      setError(msg);
      notify.error(msg, { id: 'reset-otp-err' });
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
      await api.post('/auth/reset-password', {
        email: email.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword
      });
      notify.success('Password updated', { id: 'pw-reset-ok' });
      setStep(3);
    } catch (err) {
      const msg = err.response?.data?.error || "That code didn't work";
      setError(msg);
      notify.error(msg, { id: 'pw-reset-err' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden">
        <div className="bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div>
            <span className="inline-block text-[13px] font-medium uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white mb-1.5">
              {step === 1 ? 'Step 1 of 2' : step === 2 ? 'Step 2 of 2' : 'Completed'}
            </span>
            <h1 className="text-[28px] sm:text-[32px] font-bold text-white">Reset Account Password</h1>
          </div>
          <div className="w-10 h-10 rounded-full bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-white" strokeWidth={1.6} />
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-4">
          <p className="text-[15px] text-[#475569]">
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
              <Button type="submit" variant="primary" size="md" loading={loading} className="w-full">
                {loading ? 'Sending OTP...' : 'Send Reset OTP'}
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleReset} className="space-y-4">
              <AnimatedOtpInput
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (error) setError('');
                }}
                disabled={loading}
                error={error}
                label="Verification OTP"
                helperText="Enter or paste the 6-digit reset code sent to your email or Telegram"
                autoFocus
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
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                disabled={otpCode.length < 6}
                className="w-full"
              >
                {loading ? 'Resetting...' : 'Verify OTP & Reset Password'}
              </Button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-3 pt-1">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-[13px] font-medium text-[#475569] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.5} />
                <span>Your credentials have been updated. Use your new password to sign in.</span>
              </div>
              <Button asChild variant="primary" size="md" className="w-full">
                <Link to="/login">Proceed to Login</Link>
              </Button>
            </div>
          )}

          <div className="pt-2 border-t border-[#E2E8F0] text-center text-[14px]">
            <Link
              to="/login"
              className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3 rounded-lg text-[#0F1F5C] font-semibold hover:underline"
            >
              &larr; Back to Portal Login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
