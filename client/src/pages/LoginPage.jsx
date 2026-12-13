import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getPwaConfig } from '../utils/pwa';
import { PwaInstallBanner } from '../components/pwa/PwaInstallControl';
import AlertBanner from '../components/ui/AlertBanner';
import FloatingInput from '../components/ui/FloatingInput';

export default function LoginPage({ portalRole = 'volunteer' }) {
  const { login, verifyOtp, resendOtp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const appCfg = getPwaConfig(portalRole) || getPwaConfig('volunteer');
  const isStaffPortal = portalRole === 'admin' || portalRole === 'coordinator';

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
      const data = await login(identifier.trim(), password, portalRole);
      if (data.otpRequired) {
        setOtpStep(true);
        setEmailHint(data.emailHint || '');
        const msg = data.message || 'Enter the 6-digit OTP sent to your registered email.';
        setInfo(msg);
        toast.info(msg, 'OTP Verification Sent');
      } else if (data.user) {
        toast.success(`Signed in to ${appCfg.appName}.`, 'Welcome Back');
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(getHomePathForRole(data.user.role), { replace: true });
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
      const data = await verifyOtp(otpCode.trim(), portalRole);
      if (data.user) {
        toast.success(`Signed in to ${appCfg.appName}.`, 'Verification Complete');
        if (data.user.mustChangePassword) {
          navigate('/change-password', { replace: true });
        } else {
          navigate(getHomePathForRole(data.user.role), { replace: true });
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

  const brandSubtitle =
    portalRole === 'admin'
      ? 'Restricted Administrative Console — All Units, Approvals, Reports & Audit Oversight'
      : portalRole === 'coordinator'
      ? 'NSS Staff Portal — Manage Your Assigned Unit Volunteers, Events & Attendance'
      : 'Student Volunteer App — Track Attendance %, Campus Events, QR Check-In & OD Status';

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex flex-col justify-center py-8 sm:py-12 px-4 sm:px-6">
      <div className="max-w-4xl w-full mx-auto space-y-4">
        <PwaInstallBanner compact />

        <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] overflow-hidden grid grid-cols-1 md:grid-cols-[5fr_6fr]">
          {/* Left Role-Themed Brand Panel */}
          <div className={`${appCfg.brandPanelClass} p-7 sm:p-8 text-white flex flex-col justify-between gap-8`}>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src={appCfg.icon}
                  alt={appCfg.appName}
                  className="w-12 h-12 rounded-2xl border border-white/20 shadow-sm shrink-0"
                />
                <div>
                  <span className="inline-block text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-white/90">
                    Pondicherry University NSS
                  </span>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1">
                    {otpStep ? 'Two-Factor Verification' : appCfg.appName}
                  </h1>
                </div>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">
                {otpStep
                  ? `Verification OTP sent to ${emailHint || 'your registered email'}`
                  : brandSubtitle}
              </p>

              <div className="inline-flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl">
                <img src="/images/pondilogo.png" alt="PU" className="h-7 w-auto object-contain" />
                <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-7 w-auto rounded object-contain" />
                <img src="/images/nsslogo.jpg" alt="NSS" className="h-7 w-7 rounded-full object-contain" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 self-start px-3 py-2 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={1.5} />
              {isStaffPortal ? 'Protected by Email OTP 2FA & Role RBAC' : 'Volunteer-Only Authenticated App'}
            </div>
          </div>

          {/* Right Form Side */}
          <div className="p-6 sm:p-8 flex flex-col justify-center">
            <div className="mb-6">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${appCfg.badgeClass}`}>
                  {appCfg.shortName}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                {otpStep ? 'Enter Verification Code' : `Sign in to ${appCfg.appName}`}
              </h2>
              <p className="text-xs sm:text-sm text-[#475569] mt-1">
                {otpStep
                  ? 'Enter the 6-digit one-time code sent to your registered email.'
                  : portalRole === 'volunteer'
                  ? 'Sign in with your volunteer university email and password.'
                  : portalRole === 'coordinator'
                  ? 'Sign in with your Unit Coordinator email or username.'
                  : 'Authorized NSS Administrator credentials required.'}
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
                  label={portalRole === 'volunteer' ? 'Registered Email Address' : 'Email Address or Username'}
                  placeholder={portalRole === 'volunteer' ? 'your.email@example.com' : 'Email or username'}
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
                  className={`w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-3 rounded-xl ${appCfg.bgClass} ${appCfg.bgHoverClass} disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs`}
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loading ? 'Signing in...' : `Sign In to ${appCfg.shortName}`}
                </button>

                <div className="flex items-center justify-between text-xs pt-2 gap-2">
                  <Link
                    to={appCfg.forgotPath}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    Forgot password?
                  </Link>
                  {portalRole === 'volunteer' ? (
                    <Link to="/register" className="text-[#475569] hover:text-[#172033] font-medium">
                      New volunteer? Register &rarr;
                    </Link>
                  ) : (
                    <Link to="/" className="text-[#64748B] hover:text-[#172033] font-medium">
                      &larr; Public Homepage
                    </Link>
                  )}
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
                  label="Email OTP"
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
                  className={`w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-3 rounded-xl ${appCfg.bgClass} ${appCfg.bgHoverClass} disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs`}
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={loading}
                    className="inline-flex items-center gap-1 font-semibold text-[#0F172A] hover:underline cursor-pointer"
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
    </div>
  );
}
