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
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} /> Status: Selected
        </span>
      );
    }
    if (status === 'Rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-red-800 border border-red-200 text-xs font-medium">
          <XCircle className="w-4 h-4" strokeWidth={1.5} /> Status: Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-[#111827] border border-[#111827]/10 text-xs font-medium">
        <Clock className="w-4 h-4" strokeWidth={1.5} /> Status: Active (Under Review)
      </span>
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center gap-3 mb-4 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-9 w-auto" />
            <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-9 w-auto rounded" />
            <img src="/images/nsslogo.jpg" alt="NSS" className="h-9 w-9 rounded-full" />
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Track Application Status
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Enter your Registration ID, University Register Number, Email, Mobile, or Aadhaar Number
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 mb-6">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Registration ID, reg no, email, or mobile"
            required
            className="flex-1 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
          >
            <Search className="w-4 h-4" strokeWidth={1.5} />
            {loading ? 'Searching...' : 'Search Application'}
          </button>
        </form>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 flex items-center gap-2.5 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
            <div>{error}</div>
          </div>
        )}

        {/* Step 1 Summary + Second-Factor Verification Prompt */}
        {requiresSecondFactor && summary && (
          <div className="rounded-xl border border-[#111827]/10 bg-[#F5F7FA] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111827]/10 pb-4">
              <div>
                <div className="text-xs font-medium text-[#6B7487]">Application Found</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-[#0F1F5C]">
                  {summary.registration_id}
                </div>
                <div className="text-xs text-[#4B5565] mt-0.5">
                  Assigned Unit: <span className="font-mono font-medium">{summary.unit_number}</span>
                </div>
              </div>
              {renderStatusBadge(summary.status)}
            </div>

            <form onSubmit={handleVerifySecondFactor} className="space-y-4">
              <div className="flex items-start gap-2.5 text-sm text-[#4B5565] bg-white border border-[#111827]/10 rounded-lg p-3.5">
                <ShieldCheck className="w-4 h-4 text-[#0F1F5C] shrink-0 mt-0.5" strokeWidth={1.5} />
                <div>
                  For your privacy, personal details and PDF receipt download are protected. Verify
                  your <strong className="font-medium text-[#111827]">Date of Birth</strong> or{' '}
                  <strong className="font-medium text-[#111827]">Registered Email</strong> to unlock
                  full details.
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setVerifyMethod('dob')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer ${
                    verifyMethod === 'dob'
                      ? 'bg-[#0F1F5C] text-white border-[#0F1F5C]'
                      : 'bg-white text-[#4B5565] border-[#111827]/15'
                  }`}
                >
                  Verify with Date of Birth
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyMethod('email')}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer ${
                    verifyMethod === 'email'
                      ? 'bg-[#0F1F5C] text-white border-[#0F1F5C]'
                      : 'bg-white text-[#4B5565] border-[#111827]/15'
                  }`}
                >
                  Verify with Registered Email
                </button>
              </div>

              {verifyMethod === 'dob' ? (
                <div>
                  <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="verifyDob">
                    Date of Birth
                  </label>
                  <input
                    id="verifyDob"
                    type="date"
                    value={verifyDob}
                    onChange={(e) => setVerifyDob(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm bg-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#4B5565] mb-1" htmlFor="verifyEmail">
                    Registered Email Address
                  </label>
                  <input
                    id="verifyEmail"
                    type="email"
                    value={verifyEmail}
                    onChange={(e) => setVerifyEmail(e.target.value)}
                    placeholder="Enter the email used during registration"
                    required
                    className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2.5 text-sm bg-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium cursor-pointer transition-colors duration-150"
              >
                {loading ? 'Verifying...' : 'Verify & View Full Details'}
              </button>
            </form>
          </div>
        )}

        {/* Step 2 Verified Details */}
        {registration && (
          <div className="rounded-xl border border-[#111827]/10 bg-[#F5F7FA] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111827]/10 pb-4">
              <div>
                <h2 className="text-xl font-semibold text-[#111827]">
                  {registration.applicant_name}
                </h2>
                <div className="text-sm text-[#4B5565]">
                  Registration ID:{' '}
                  <strong className="font-mono font-semibold text-[#B91C1C]">
                    {registration.registration_id}
                  </strong>
                </div>
              </div>
              {renderStatusBadge(registration.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-white rounded-xl border border-[#111827]/10 p-4">
              <div>
                <span className="text-[#6B7487]">NSS Unit:</span>{' '}
                <strong className="font-mono font-medium text-[#0F1F5C]">{registration.unit_number}</strong>
              </div>
              <div>
                <span className="text-[#6B7487]">Univ Reg No:</span>{' '}
                <span className="font-mono text-xs font-medium">{registration.univ_reg_no}</span>
              </div>
              <div>
                <span className="text-[#6B7487]">Course:</span>{' '}
                <span className="font-medium">{registration.course}</span>
              </div>
              <div>
                <span className="text-[#6B7487]">Department:</span>{' '}
                <span className="font-medium">{registration.department}</span>
              </div>
              <div>
                <span className="text-[#6B7487]">Year of Study:</span>{' '}
                <span className="font-medium">{registration.year_of_study}</span>
              </div>
              <div>
                <span className="text-[#6B7487]">Aadhaar (Masked):</span>{' '}
                <span className="font-mono text-xs font-medium">{registration.aadhaar_masked}</span>
              </div>
              <div>
                <span className="text-[#6B7487]">Submitted On:</span>{' '}
                <span className="font-medium tabular-nums">
                  {new Date(registration.created_at).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            {registration.status === 'Selected' && (() => {
              const parsedYear = registration.created_at ? new Date(registration.created_at).getFullYear() : NaN;
              const batchYear = Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear();
              return (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1.5">
                  <div className="font-semibold text-emerald-800">Application Selected</div>
                  <p>
                    You have been selected as an NSS Volunteer for Pondicherry University (Batch {batchYear}).
                    Check your email for your Volunteer Portal login credentials.
                  </p>
                </div>
              );
            })()}

            {registration.status === 'Rejected' && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-900">
                <div className="font-semibold mb-1">Selection Status Notice</div>
                <p>
                  Thank you for applying to the National Service Scheme (NSS), Pondicherry
                  University. Unfortunately, you have not been selected for the current volunteer
                  batch.
                </p>
              </div>
            )}

            {registration.status === 'Active' && (
              <div className="rounded-lg bg-white border border-[#111827]/10 p-4 text-sm text-[#4B5565] space-y-1">
                <div className="font-semibold text-[#111827]">Selection Process Instructions</div>
                <p>
                  Your application is active and under review. Please keep a printout of your
                  application receipt for the selection interview.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/track/${encodeURIComponent(registration.registration_id)}/pdf`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-red-800 text-white text-sm font-medium transition-colors duration-150"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} />
                Download Receipt (PDF)
              </a>

              {registration.status === 'Active' && (
                <a
                  href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-sm font-medium transition-colors duration-150"
                >
                  Join Selection WhatsApp Group <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
