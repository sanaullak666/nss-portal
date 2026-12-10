import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import AlertBanner from '../components/ui/AlertBanner';
import FieldLabel from '../components/ui/FieldLabel';

export default function LoginPage() {
  const { login, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
        setInfo(data.message || 'Enter the 6-digit OTP sent to your registered email.');
      } else if (data.user) {
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(getHomePathForRole(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please verify your credentials.');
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
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(getHomePathForRole(data.user.role), { replace: true });
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid or expired OTP.');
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
      setInfo(data.message || 'A new OTP has been sent to your email.');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to resend OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden grid grid-cols-1 md:grid-cols-[5fr_6fr]">
        {/* Left Institutional Brand Side */}
        <div className="bg-[#091442] p-8 text-white flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2.5 bg-white px-2.5 py-1.5 rounded-xl">
              <img src="/images/pondilogo.png" alt="PU" className="h-8 w-auto object-contain" />
              <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-8 w-auto rounded object-contain" />
              <img src="/images/nsslogo.jpg" alt="NSS" className="h-8 w-8 rounded-full object-contain" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {otpStep ? 'Two-Factor Email Verification' : 'Pondicherry University NSS Portal'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {otpStep
                ? `Verification OTP sent to ${emailHint || 'your email'}`
                : 'Unified sign-in for Administrators, Unit Programme Officers, and Selected Volunteers.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 self-start px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={1.5} />
            Protected by Email OTP 2FA
          </div>
        </div>

        {/* Right Sign-In Form Side */}
        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[#0F172A]">
              {otpStep ? 'Enter Verification Code' : 'Sign in to your account'}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">
              {otpStep
                ? 'Enter the 6-digit one-time code sent to your email.'
                : 'Use your registered university email or coordinator username.'}
            </p>
          </div>

          {error && <div className="mb-4"><AlertBanner type="error">{error}</AlertBanner></div>}
          {info && <div className="mb-4"><AlertBanner type="success">{info}</AlertBanner></div>}

          {!otpStep ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <FieldLabel htmlFor="identifier" required>
                  Email Address or Username
                </FieldLabel>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3.5" strokeWidth={1.5} />
                  <input
                    id="identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Email or username"
                    required
                    autoFocus
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]"
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="password" required>
                  Password
                </FieldLabel>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3.5" strokeWidth={1.5} />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-slate-200/50 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
              >
                {loading ? 'Signing in...' : 'Sign In to NSS Portal'}
              </button>

              <div className="flex items-center justify-between text-xs pt-2">
                <Link to="/forgot-password" className="font-semibold text-[#0F1F5C] hover:underline">
                  Forgot password?
                </Link>
                <Link to="/" className="text-[#475569] hover:text-[#0F172A] font-medium">
                  New volunteer? Register &rarr;
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <div>
                <FieldLabel htmlFor="otp_code" required hint="6 digits">
                  Email OTP
                </FieldLabel>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3.5" strokeWidth={1.5} />
                  <input
                    id="otp_code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="6-digit OTP"
                    required
                    autoFocus
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono tabular-nums tracking-[0.2em] font-medium focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
              >
                {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={loading}
                  className="inline-flex items-center gap-1 font-semibold text-[#0F1F5C] hover:underline cursor-pointer"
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
                  className="text-[#475569] hover:text-[#0F172A] cursor-pointer"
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
