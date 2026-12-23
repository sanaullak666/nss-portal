import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import notify from '../lib/toast';
import { NSS_PU_APP } from '../utils/pwa';
import { PwaInstallBanner } from '../components/pwa/PwaInstallControl';
import AlertBanner from '../components/ui/AlertBanner';
import AnimatedOtpInput from '../components/ui/AnimatedOtpInput';
import FloatingInput from '../components/ui/FloatingInput';
import { Button } from '@/components/ui/button';

export default function LoginPage() {
  const { login, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const resolvePostLoginPath = (role) => {
    const fallback = getHomePathForRole(role);
    const fromLoc = location.state?.from;
    const requestedPath = fromLoc?.pathname
      ? `${fromLoc.pathname}${fromLoc.search || ''}`
      : '';
    if (requestedPath && requestedPath.startsWith(`/${role}/`)) {
      return requestedPath;
    }
    return fallback;
  };

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [emailHint, setEmailHint] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await login(identifier.trim(), password);
      if (data.otpRequired) {
        setOtpStep(true);
        setEmailHint(data.emailHint || '');
        notify.info(`Code sent to ${data.emailHint || 'your email'}`, { id: 'otp-sent' });
      } else if (data.user) {
        notify.success('Welcome back', { id: 'login-ok' });
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(resolvePostLoginPath(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Invalid credentials';
      setError(msg);
      notify.error(msg, { id: 'login-err' });
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await verifyOtp(otpCode.trim());
      if (data.user) {
        notify.success('Welcome back', { id: 'login-ok' });
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(resolvePostLoginPath(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      const raw = err.response?.data?.error || '';
      const msg = raw.toLowerCase().includes('invalid') ? "That code didn't work" : raw || 'Verification failed';
      setError(msg);
      notify.error(msg, { id: 'otp-err' });
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setLoading(true);
    try {
      await resendOtp();
      notify.info(`Code sent to ${emailHint || 'your email'}`, { id: 'otp-sent' });
    } catch (err) {
      const msg = err.response?.data?.error || 'Could not resend code';
      setError(msg);
      notify.error(msg, { id: 'otp-resend-err' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-4">
      <PwaInstallBanner compact />

      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden grid grid-cols-1 md:grid-cols-[5fr_6fr]">
        {/* Left Institutional Brand Side */}
        <div className="bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] p-7 sm:p-8 text-white flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-full shadow-xs">
              <img src="/images/pondilogo.png" alt="PU" className="h-7 w-auto object-contain" />
              <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-7 w-auto rounded object-contain" />
              <img src="/images/nsslogo.jpg" alt="NSS" className="h-7 w-7 rounded-full object-contain" />
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-white">
              {otpStep ? 'Two-Factor Email Verification' : 'NSS PU Portal'}
            </h1>
            <p className="text-[15px] text-white/85 leading-relaxed">
              {otpStep
                ? `Verification OTP sent to ${emailHint || 'your registered email'}`
                : 'Unified sign-in for Pondicherry University NSS Volunteers, Unit Leaders, and Administrators.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-full bg-white/15 border border-white/25 text-[13px] font-medium text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" strokeWidth={1.6} />
            Protected by Secure Role Access &amp; Email OTP
          </div>
        </div>

        {/* Right Sign-In Form Side */}
        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-[20px] font-semibold text-[#0F172A]">
              {otpStep ? 'Enter Verification Code' : 'Sign in to NSS PU'}
            </h2>
            <p className="text-[13px] font-medium text-[#475569] mt-1">
              {otpStep
                ? 'Enter the 6-digit one-time code sent to your email.'
                : 'Use your registered university email or Unit Leader / Admin username.'}
            </p>
          </div>

          {error && <div className="mb-4"><AlertBanner type="error">{error}</AlertBanner></div>}

          {!otpStep ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <FloatingInput
                id="identifier"
                name="identifier"
                type="text"
                label="Email Address or Username"
                placeholder="Email or username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                icon={Mail}
                required
                autoFocus
              />

              <FloatingInput
                id="password"
                name="password"
                type="password"
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                icon={Lock}
                required
              />

              <Button type="submit" variant="primary" size="md" loading={loading} className="w-full">
                {loading ? 'Signing in...' : 'Sign In to NSS PU'}
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] pt-1">
                <Link
                  to="/forgot-password"
                  className="inline-flex items-center min-h-[44px] sm:min-h-[36px] px-2 -mx-2 rounded-lg font-semibold text-[#991B1B] hover:underline"
                >
                  Forgot password?
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center min-h-[44px] sm:min-h-[36px] px-2 -mx-2 rounded-lg text-[#475569] hover:text-[#172033] font-semibold"
                >
                  New volunteer? Register &rarr;
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <AnimatedOtpInput
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (error) setError('');
                }}
                disabled={loading}
                error={error}
                label="Verification OTP"
                helperText="Enter or paste the 6-digit code sent to your email or Telegram"
                autoFocus
              />

              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                disabled={otpCode.length < 6}
                className="w-full"
              >
                {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResendOtp}
                  disabled={loading}
                  className="gap-1.5 font-semibold text-[#991B1B]"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} /> Resend OTP
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setError('');
                  }}
                >
                  Use another account
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
