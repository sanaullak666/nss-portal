import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { NSS_PU_APP } from '../utils/pwa';
import { PwaInstallBanner } from '../components/pwa/PwaInstallControl';
import AlertBanner from '../components/ui/AlertBanner';
import FloatingInput from '../components/ui/FloatingInput';

export default function LoginPage() {
  const { login, verifyOtp, resendOtp } = useAuth();
  const toast = useToast();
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
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const data = await login(identifier.trim(), password);
      if (data.otpRequired) {
        setOtpStep(true);
        setEmailHint(data.emailHint || '');
        const msg = data.message || 'Enter the 6-digit OTP sent to your registered email.';
        setInfo(msg);
        toast.info(msg, 'OTP Verification Sent');
      } else if (data.user) {
        toast.success(`Signed in to ${NSS_PU_APP.appName}.`, 'Welcome Back');
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(resolvePostLoginPath(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Login failed. Please verify your credentials.';
      setError(msg);
      toast.error(msg, 'Sign-In Failed');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const data = await verifyOtp(otpCode.trim());
      if (data.user) {
        toast.success(`Verification complete. Redirecting to ${NSS_PU_APP.appName}.`, 'Signed In');
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(resolvePostLoginPath(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Invalid or expired OTP.';
      setError(msg);
      toast.error(msg, 'OTP Verification Failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const data = await resendOtp();
      const msg = data.message || 'A new OTP has been sent to your email.';
      setInfo(msg);
      toast.info(msg, 'OTP Resent');
    } catch (err) {
      const msg = err.response?.data?.error || 'Unable to resend OTP.';
      setError(msg);
      toast.error(msg, 'OTP Resend Failed');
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
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {otpStep ? 'Two-Factor Email Verification' : 'NSS PU Portal'}
            </h1>
            <p className="text-sm text-white/85 leading-relaxed">
              {otpStep
                ? `Verification OTP sent to ${emailHint || 'your registered email'}`
                : 'Unified sign-in for Pondicherry University NSS Volunteers, Unit Leaders, and Administrators.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-full bg-white/15 border border-white/25 text-xs font-medium text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" strokeWidth={1.6} />
            Protected by Secure Role Access &amp; Email OTP
          </div>
        </div>

        {/* Right Sign-In Form Side */}
        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#0F172A]">
              {otpStep ? 'Enter Verification Code' : 'Sign in to NSS PU'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">
              {otpStep
                ? 'Enter the 6-digit one-time code sent to your email.'
                : 'Use your registered university email or Unit Leader / Admin username.'}
            </p>
          </div>

          {error && <div className="mb-4"><AlertBanner type="error">{error}</AlertBanner></div>}
          {info && <div className="mb-4"><AlertBanner type="success">{info}</AlertBanner></div>}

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

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-3 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Signing in...' : 'Sign In to NSS PU'}
              </button>

              <div className="flex items-center justify-between text-xs pt-2">
                <Link to="/forgot-password" className="font-semibold text-[#991B1B] hover:underline">
                  Forgot password?
                </Link>
                <Link to="/register" className="text-[#475569] hover:text-[#172033] font-medium">
                  New volunteer? Register &rarr;
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <FloatingInput
                id="otp_code"
                name="otp_code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                label="Verification OTP"
                hint="6 digits"
                placeholder="Enter 6-digit code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                icon={KeyRound}
                inputClassName="font-mono tabular-nums tracking-[0.2em] font-semibold"
                required
                autoFocus
              />

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-3 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={loading}
                  className="inline-flex items-center gap-1 font-semibold text-[#991B1B] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} /> Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setError('');
                    setInfo('');
                  }}
                  className="text-[#475569] hover:text-[#172033] cursor-pointer"
                >
                  Use another account
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
