import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Search,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import AlertBanner from '../components/ui/AlertBanner';
import ChoiceGroup from '../components/ui/ChoiceGroup';
import FieldLabel from '../components/ui/FieldLabel';
import FloatingInput from '../components/ui/FloatingInput';
import ModernDatePicker from '../components/ui/ModernDatePicker';
import PageHero from '../components/ui/PageHero';
import StatusBadge from '../components/ui/StatusBadge';

export default function TrackPage() {
  const toast = useToast();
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
      const msg = err.response?.data?.error || 'Unable to locate registration record.';
      setError(msg);
      toast.error(msg, 'Lookup Failed');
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
        toast.success('Identity verified. Full registration details unlocked.', 'Record Unlocked');
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Verification failed. Please check your details.';
      setError(msg);
      toast.error(msg, 'Verification Failed');
    } finally {
      setLoading(false);
    }
  };

  const renderStatusBadge = (status) => {
    if (status === 'Selected') {
      return (
        <StatusBadge tone="success">
          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Status: Selected
        </StatusBadge>
      );
    }
    if (status === 'Rejected') {
      return (
        <StatusBadge tone="danger">
          <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Status: Rejected
        </StatusBadge>
      );
    }
    return (
      <StatusBadge tone="neutral">
        <Clock className="w-3.5 h-3.5" strokeWidth={1.5} /> Status: Active (Under Review)
      </StatusBadge>
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <PageHero
        badges={[
          { label: 'PU NSS Application Registry' },
          { label: 'Privacy Verified · 2-Step Lookup' }
        ]}
        title="Track Application Status"
        subtitle="Enter your Registration ID, University Register Number, Email, Mobile, or Aadhaar Number to check selection updates and download your receipt."
      />

      <div className="bg-white rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row sm:items-start gap-3">
          <div className="flex-1 min-w-0">
            <FloatingInput
              id="track-query"
              name="query"
              type="text"
              label="Registration ID, Register No, Email, Mobile or Aadhaar"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              icon={Search}
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-h-[50px] px-5 py-3 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shrink-0 shadow-xs"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
            ) : (
              <Search className="w-4 h-4" strokeWidth={1.5} />
            )}
            {loading ? 'Searching...' : 'Search Application'}
          </button>
        </form>

        <AlertBanner type="error">{error}</AlertBanner>

        {/* Step 1 Summary + Second-Factor Verification Prompt */}
        {requiresSecondFactor && summary && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="text-xs font-semibold text-[#64748B]">Application Found</div>
                <div className="text-lg font-mono font-semibold tabular-nums text-[#0F1F5C]">
                  {summary.registration_id}
                </div>
                <div className="text-xs text-[#475569] mt-0.5">
                  Assigned Unit: <span className="font-mono font-semibold text-[#0F1F5C]">{summary.unit_number}</span>
                </div>
              </div>
              {renderStatusBadge(summary.status)}
            </div>

            <form onSubmit={handleVerifySecondFactor} className="space-y-4">
              <div className="flex items-start gap-2.5 text-sm text-[#475569] bg-white border border-[#E2E8F0] rounded-xl p-4">
                <ShieldCheck className="w-4 h-4 text-[#0F1F5C] shrink-0 mt-0.5" strokeWidth={1.5} />
                <div>
                  For your privacy, personal details and PDF receipt download are protected. Verify
                  your <strong className="font-semibold text-[#0F172A]">Date of Birth</strong> or{' '}
                  <strong className="font-semibold text-[#0F172A]">Registered Email</strong> to unlock
                  full details.
                </div>
              </div>

              <div>
                <FieldLabel>Verification Method</FieldLabel>
                <ChoiceGroup
                  id="verifyMethod"
                  name="verifyMethod"
                  variant="segmented"
                  value={verifyMethod}
                  onChange={(e) => setVerifyMethod(e.target.value)}
                  layout="grid-2"
                  options={[
                    { value: 'dob', label: 'Date of Birth' },
                    { value: 'email', label: 'Registered Email' }
                  ]}
                />
              </div>

              {verifyMethod === 'dob' ? (
                <ModernDatePicker
                  id="verifyDob"
                  name="verifyDob"
                  label="Date of Birth"
                  value={verifyDob}
                  onChange={(e) => setVerifyDob(e.target.value)}
                  maxDate={new Date().toISOString().slice(0, 10)}
                  defaultViewYear={2004}
                  required
                />
              ) : (
                <FloatingInput
                  id="verifyEmail"
                  name="verifyEmail"
                  type="email"
                  label="Registered Email Address"
                  value={verifyEmail}
                  onChange={(e) => setVerifyEmail(e.target.value)}
                  icon={Mail}
                  helperText="Enter the email address used during registration"
                  required
                />
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading ? 'Verifying...' : 'Verify & View Full Details'}
              </button>
            </form>
          </div>
        )}

        {/* Step 2 Verified Details */}
        {registration && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  {registration.applicant_name}
                </h2>
                <div className="text-sm text-[#475569]">
                  Registration ID:{' '}
                  <strong className="font-mono font-semibold text-[#C81E2B]">
                    {registration.registration_id}
                  </strong>
                </div>
              </div>
              {renderStatusBadge(registration.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-white rounded-xl border border-[#E2E8F0] p-5">
              <div>
                <span className="text-[#64748B]">NSS Unit:</span>{' '}
                <strong className="font-mono font-semibold text-[#0F1F5C]">{registration.unit_number}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">Univ Reg No:</span>{' '}
                <span className="font-mono text-xs font-medium text-[#0F172A]">{registration.univ_reg_no}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Course:</span>{' '}
                <span className="font-medium text-[#0F172A]">{registration.course}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Department:</span>{' '}
                <span className="font-medium text-[#0F172A]">{registration.department}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Year of Study:</span>{' '}
                <span className="font-medium text-[#0F172A]">{registration.year_of_study}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Aadhaar (Masked):</span>{' '}
                <span className="font-mono text-xs font-medium text-[#0F172A]">{registration.aadhaar_masked}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Submitted On:</span>{' '}
                <span className="font-medium tabular-nums text-[#0F172A]">
                  {new Date(registration.created_at).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            {registration.status === 'Selected' && (() => {
              const parsedYear = registration.created_at ? new Date(registration.created_at).getFullYear() : NaN;
              const batchYear = Number.isFinite(parsedYear) ? parsedYear : new Date().getFullYear();
              return (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1.5">
                  <div className="font-semibold text-emerald-800">Application Selected</div>
                  <p>
                    You have been selected as an NSS Volunteer for Pondicherry University (Batch {batchYear}).
                    Check your email for your Volunteer Portal login credentials.
                  </p>
                </div>
              );
            })()}

            {registration.status === 'Rejected' && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-900">
                <div className="font-semibold mb-1">Selection Status Notice</div>
                <p>
                  Thank you for applying to the National Service Scheme (NSS), Pondicherry
                  University. Unfortunately, you have not been selected for the current volunteer
                  batch.
                </p>
              </div>
            )}

            {registration.status === 'Active' && (
              <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 text-sm text-[#475569] space-y-1">
                <div className="font-semibold text-[#0F172A]">Selection Process Instructions</div>
                <p>
                  Your application is active and under review. Please keep a printout of your
                  application receipt for the selection interview.
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href={`/api/track/${encodeURIComponent(registration.registration_id)}/pdf`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C81E2B] hover:bg-[#991B1B] text-white text-sm font-semibold transition-colors duration-150"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} />
                Download Receipt (PDF)
              </a>

              {registration.status === 'Active' && (
                <a
                  href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-sm font-semibold transition-colors duration-150"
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
