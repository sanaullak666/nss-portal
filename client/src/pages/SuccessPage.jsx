import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Download, ExternalLink, Search, ArrowLeft } from 'lucide-react';
import api from '../api/client';
import ProfileSkeleton from '../components/ui/ProfileSkeleton';
import ScrambleText from '@/components/ui/scramble-text';

export default function SuccessPage() {
  const { registrationId } = useParams();
  const location = useLocation();
  const [registration, setRegistration] = useState(location.state?.registration || null);
  const [canDownloadPdf, setCanDownloadPdf] = useState(Boolean(location.state?.registration));
  const [loading, setLoading] = useState(!location.state?.registration);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get(`/registration/${encodeURIComponent(registrationId)}`)
      .then((res) => {
        if (!active) return;
        setRegistration(res.data.registration);
        setCanDownloadPdf(Boolean(res.data.canDownloadPdf));
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error || 'Registration confirmation record not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [registrationId]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <ProfileSkeleton />
      </div>
    );
  }

  if (error || !registration) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-8">
          <h1 className="text-xl font-bold text-[#0F172A] mb-2">Registration Not Found</h1>
          <p className="text-sm text-[#475569] mb-6">{error}</p>
          <Link
            to="/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1F5C] text-white text-sm font-semibold hover:bg-[#172E7C] transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Back to Registration Form
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-6 sm:p-8 text-center">
        <div className="inline-flex items-center justify-center gap-3 mb-5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-9 w-auto" />
          <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-9 w-auto rounded" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-9 w-9 rounded-full" />
        </div>

        <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
        </div>

        <h1 className="text-2xl font-bold text-[#0F172A]">
          Registration Submitted
        </h1>
        <p className="text-sm text-[#475569] mt-1 mb-6">
          Pondicherry University National Service Scheme Wing
        </p>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-6 mb-6">
          <div className="text-xs font-semibold text-[#64748B]">
            Official Registration ID
          </div>
          <div className="text-2xl sm:text-3xl font-mono font-semibold tabular-nums text-[#C81E2B] mt-1">
            <ScrambleText text={registration.registration_id} speed={25} />
          </div>
          <div className="mt-3 text-sm text-[#475569]">
            Assigned Unit:{' '}
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#EEF2FF] border border-[#0F1F5C]/15 font-mono text-xs font-semibold text-[#0F1F5C]">
              {registration.unit_number}
            </span>
          </div>
        </div>

        <div className="text-left bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-5 mb-6 text-sm text-[#475569]">
          <h2 className="font-semibold text-[#0F172A] mb-2">Important Notes</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="font-semibold text-[#0F172A]">Save this Registration ID</strong> for future reference, tracking, and
              certificate verification.
            </li>
            <li>
              <strong className="font-semibold text-[#0F172A]">Join the WhatsApp group</strong> for selection interview updates:{' '}
              <a
                href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0F1F5C] font-semibold underline inline-flex items-center gap-1"
              >
                Join WhatsApp Group <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
              </a>
            </li>
            <li>Take a printout of your application form receipt for the selection interview.</li>
          </ul>
        </div>

        <div className="flex flex-col gap-3 items-center mb-6">
          {canDownloadPdf ? (
            <a
              href={`/api/track/${encodeURIComponent(registration.registration_id)}/pdf`}
              className="w-full max-w-md inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white font-semibold text-sm transition-colors duration-150 shadow-sm"
            >
              <Download className="w-4 h-4" strokeWidth={1.5} />
              Download / Print Application Form Receipt (PDF)
            </a>
          ) : (
            <Link
              to="/track-registration"
              className="w-full max-w-md inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white font-semibold text-sm transition-colors duration-150 shadow-sm"
            >
              <Search className="w-4 h-4" strokeWidth={1.5} />
              Verify on Track Page to Download PDF Receipt
            </Link>
          )}

          <a
            href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full max-w-md inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#15803D] hover:bg-emerald-800 text-white font-semibold text-sm transition-colors duration-150 shadow-sm"
          >
            Join Selection WhatsApp Group <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
          </a>
        </div>

        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            to="/track-registration"
            className="px-5 py-2 rounded-full border border-[#E2E8F0] text-sm font-semibold text-[#172033] hover:bg-[#F8FAFC] transition-colors duration-150"
          >
            Track Status
          </Link>
          <Link
            to="/"
            className="px-5 py-2 rounded-full text-sm font-semibold text-[#991B1B] hover:bg-red-50 transition-colors duration-150"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
