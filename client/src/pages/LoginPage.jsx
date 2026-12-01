import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, KeyRound, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login, verifyOtp, resendOtp } = useAuth();
  const navigate = useNavigate();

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
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-[#0F1F5C] px-6 py-6 text-center text-white">
          <div className="flex items-center justify-center gap-3 mb-3">
            <img src="/images/pondilogo.png" alt="PU" className="h-10 w-auto bg-white rounded p-1" />
            <img src="/images/nsslogo.jpg" alt="NSS" className="h-10 w-10 rounded-full bg-white p-0.5" />
          </div>
          <h1 className="text-xl font-extrabold">
            {otpStep ? 'Two-Factor Email Verification' : 'PU NSS Portal Login'}
          </h1>
          <p className="text-xs text-blue-200 mt-1">
            {otpStep
              ? `Verification OTP sent to ${emailHint || 'your email'}`
              : 'Admin, Unit Coordinator & Volunteer Sign In'}
          </p>
        </div>

        <div className="p-6 sm:p-7">
          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div>{error}</div>
            </div>
          )}

          {info && (
            <div className="mb-4 rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-800 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>{info}</div>
            </div>
          )}

          {!otpStep ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="identifier">
                  Email Address or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter email or username"
                    required
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#0F1F5C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="password">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#0F1F5C]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-bold shadow cursor-pointer transition"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>

              <div className="flex items-center justify-between text-xs pt-2">
                <Link to="/forgot-password" className="font-semibold text-[#0F1F5C] hover:underline">
                  Forgot password?
                </Link>
                <Link to="/" className="text-slate-500 hover:text-slate-700">
                  Public Registration
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="otp_code">
                  6-Digit Email OTP
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    id="otp_code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter 6-digit OTP"
                    required
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm tracking-widest font-bold focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#0F1F5C]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-bold shadow cursor-pointer transition"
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
                  <RefreshCw className="w-3.5 h-3.5" /> Resend OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep(false);
                    setOtpCode('');
                    setError('');
                    setInfo('');
                  }}
                  className="text-slate-500 hover:text-slate-700 cursor-pointer"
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
