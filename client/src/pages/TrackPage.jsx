import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import api from '../api/client';

export default function TrackPage() {
  const [query, setQuery] = useState('');
  const [verifyMethod, setVerifyMethod] = useState('dob');
  const [verifyDob, setVerifyDob] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');

  const [summary, setSummary] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [requiresSecondFactor, setRequiresSecondFactor] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    setError('');
    setRegistration(null);
    setSummary(null);
    setRequiresSecondFactor(false);
    setVerifyDob('');
    setVerifyEmail('');

    setLoading(true);
    try {
      const res = await api.post('/track', { query: query.trim() });
      if (res.data?.verified && res.data?.registration) {
        setRegistration(res.data.registration);
      } else if (res.data?.requiresSecondFactor) {
        setRequiresSecondFactor(true);
        setSummary(res.data.summary);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to locate registration record.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySecondFactor = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = {
        query: query.trim(),
        ...(verifyMethod === 'dob' ? { verifyDob } : { verifyEmail: verifyEmail.trim() })
      };
      const res = await api.post('/track', payload);
      if (res.data?.verified && res.data?.registration) {
        setRegistration(res.data.registration);
        setRequiresSecondFactor(false);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Verification failed. Please check your details.');
    } finally {
      setLoading(false);
    }
  };

  const renderStatusBadge = (status) => {
    if (status === 'Selected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-extrabold">
          <CheckCircle2 className="w-4 h-4" /> Status: Selected
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-800 border border-red-300 text-xs font-extrabold">
          <XCircle className="w-4 h-4" /> Status: Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-300 text-xs font-extrabold">
        <Clock className="w-4 h-4" /> Status: Active (Under Review)
      </span>
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-3 mb-4">
            <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-11 w-auto" />
            <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-11 w-auto rounded" />
            <img src="/images/nsslogo.jpg" alt="NSS" className="h-11 w-11 rounded-full" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F1F5C]">
            Track Volunteer Application Status
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enter your Registration ID, University Register Number, Email, Mobile, or Aadhaar Number
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. PUNSS-U1001 or 25MCA00PY0085"
            required
            className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#0F1F5C]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Searching...' : 'Search Application'}
          </button>
        </form>

        {error && (
          <div className="mb-6 rounded-xl border-l-4 border-red-600 bg-red-50 p-4 text-red-800 flex items-center gap-3 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <div>{error}</div>
          </div>
        )}

        {/* Step 1 Summary + Second-Factor Verification Prompt */}
        {requiresSecondFactor && summary && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-bold uppercase text-slate-500">Application Found</div>
                <div className="text-lg font-extrabold text-[#0F1F5C]">{summary.registration_id}</div>
                <div className="text-xs text-slate-600 font-semibold mt-0.5">
                  Assigned Unit: {summary.unit_number}
                </div>
              </div>
              {renderStatusBadge(summary.status)}
            </div>

            <form onSubmit={handleVerifySecondFactor} className="space-y-4">
              <div className="flex items-start gap-2.5 text-sm text-slate-700 bg-white border border-blue-200 rounded-lg p-3.5">
                <ShieldCheck className="w-5 h-5 text-[#0F1F5C] shrink-0 mt-0.5" />
                <div>
                  For your privacy, personal details and PDF receipt download are protected. Verify
                  your <strong>Date of Birth</strong> or <strong>Registered Email</strong> to unlock
                  full details.
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setVerifyMethod('dob')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    verifyMethod === 'dob'
                      ? 'bg-[#0F1F5C] text-white border-[#0F1F5C]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Verify with Date of Birth
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyMethod('email')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    verifyMethod === 'email'
                      ? 'bg-[#0F1F5C] text-white border-[#0F1F5C]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Verify with Registered Email
                </button>
              </div>

              {verifyMethod === 'dob' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="verifyDob">
                    Date of Birth
                  </label>
                  <input
                    id="verifyDob"
                    type="date"
                    value={verifyDob}
                    onChange={(e) => setVerifyDob(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="verifyEmail">
                    Registered Email Address
                  </label>
                  <input
                    id="verifyEmail"
                    type="email"
                    value={verifyEmail}
                    onChange={(e) => setVerifyEmail(e.target.value)}
                    placeholder="Enter the email used during registration"
                    required
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-bold cursor-pointer transition"
              >
                {loading ? 'Verifying...' : 'Verify & View Full Details'}
              </button>
            </form>
          </div>
        )}

        {/* Step 2 Verified Details */}
        {registration && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#0F1F5C]">
                  {registration.applicant_name}
                </h2>
                <div className="text-sm text-slate-600">
                  Registration ID:{' '}
                  <strong className="text-red-700">{registration.registration_id}</strong>
                </div>
              </div>
              {renderStatusBadge(registration.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-white rounded-xl border border-slate-200 p-4">
              <div>
                <span className="text-slate-500 font-semibold">NSS Unit:</span>{' '}
                <strong className="text-[#0F1F5C]">{registration.unit_number}</strong>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Univ Reg No:</span>{' '}
                <span className="font-medium">{registration.univ_reg_no}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Course:</span>{' '}
                <span className="font-medium">{registration.course}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Department:</span>{' '}
                <span className="font-medium">{registration.department}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Year of Study:</span>{' '}
                <span className="font-medium">{registration.year_of_study}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Aadhaar (Masked):</span>{' '}
                <span className="font-mono font-medium">{registration.aadhaar_masked}</span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Submitted On:</span>{' '}
                <span className="font-medium">
                  {new Date(registration.created_at).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            {registration.status === 'Selected' && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-4 text-sm text-emerald-900 space-y-2">
                <div className="font-bold text-emerald-800">Congratulations! You are Selected!</div>
                <p>
                  You have been officially selected as an NSS Volunteer for Pondicherry University
                  (Batch 2026). Check your email for your Volunteer Portal login credentials.
                </p>
              </div>
            )}

            {registration.status === 'Rejected' && (
              <div className="rounded-xl bg-red-50 border border-red-300 p-4 text-sm text-red-900">
                <div className="font-bold mb-1">Selection Status Notice</div>
                <p>
                  Thank you for applying to the National Service Scheme (NSS), Pondicherry
                  University. Unfortunately, you have not been selected for the current volunteer
                  batch.
                </p>
              </div>
            )}

            {registration.status === 'Active' && (
              <div className="rounded-xl bg-sky-50 border border-sky-200 p-4 text-sm text-slate-700 space-y-1.5">
                <div className="font-bold text-[#0F1F5C]">Selection Process Instructions:</div>
                <p>
                  Your application is active and under review. Please keep a printout of your
                  application receipt for the selection interview.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/track/${encodeURIComponent(registration.registration_id)}/pdf`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-bold transition"
              >
                <Download className="w-4 h-4" />
                Download Receipt (PDF)
              </a>

              {registration.status === 'Active' && (
                <a
                  href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition"
                >
                  Join Selection WhatsApp Group <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
