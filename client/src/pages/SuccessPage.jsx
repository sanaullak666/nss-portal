import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Download, ExternalLink, Search, ArrowLeft } from 'lucide-react';
import api from '../api/client';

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
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="inline-block w-10 h-10 border-4 border-[#0F1F5C] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !registration) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl shadow-md border border-slate-200 p-8">
          <h1 className="text-xl font-extrabold text-slate-900 mb-2">Registration Not Found</h1>
          <p className="text-sm text-slate-600 mb-6">{error}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1F5C] text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Registration Form
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6 sm:p-10 text-center">
        <div className="flex items-center justify-center gap-3 mb-5">
          <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-11 w-auto" />
          <img src="/images/40yearslogo.jpg" alt="40 Years" className="h-11 w-auto rounded" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-11 w-11 rounded-full" />
        </div>

        <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1F5C]">
          Registration Successful!
        </h1>
        <p className="text-slate-600 mt-1 mb-6">
          Welcome to the Pondicherry University NSS Wing family!
        </p>

        <div className="bg-slate-50 border-2 border-dashed border-[#0F1F5C] rounded-xl p-6 mb-6">
          <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
            Your Official Registration ID
          </div>
          <div className="text-2xl sm:text-3xl font-black text-red-700 tracking-wide mt-1">
            {registration.registration_id}
          </div>
          <div className="mt-3 text-sm font-semibold text-[#0F1F5C]">
            Assigned Unit:{' '}
            <span className="inline-block px-3 py-0.5 rounded-full bg-blue-100 text-[#0F1F5C] font-bold">
              {registration.unit_number}
            </span>
          </div>
        </div>

        <div className="text-left bg-sky-50 border border-sky-200 rounded-xl p-5 mb-6 text-sm text-slate-700">
          <h2 className="font-bold text-[#0F1F5C] mb-2">Important Notes:</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Save this Registration ID</strong> for future reference, tracking, and
              certificate verification.
            </li>
            <li>
              <strong>Join the WhatsApp group</strong> for selection interview updates:{' '}
              <a
                href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-700 font-bold underline inline-flex items-center gap-1"
              >
                Join WhatsApp Group <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </li>
            <li>Take a printout of your application form receipt for the selection interview.</li>
          </ul>
        </div>

        <div className="flex flex-col gap-3 items-center mb-6">
          {canDownloadPdf ? (
            <a
              href={`/api/track/${encodeURIComponent(registration.registration_id)}/pdf`}
              className="w-full max-w-md inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm shadow transition"
            >
              <Download className="w-4 h-4" />
              Download / Print Application Form Receipt (PDF)
            </a>
          ) : (
            <Link
              to="/track-registration"
              className="w-full max-w-md inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-sm shadow transition"
            >
              <Search className="w-4 h-4" />
              Verify on Track Page to Download PDF Receipt
            </Link>
          )}

          <a
            href="https://chat.whatsapp.com/C9CDzrf616b9VgzbayKWF3?s=qt&p=a&ilr=1"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full max-w-md inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow transition"
          >
            Join Selection WhatsApp Group <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            to="/track-registration"
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Track Status
          </Link>
          <Link
            to="/"
            className="px-4 py-2 rounded-lg text-sm font-semibold text-[#0F1F5C] hover:bg-blue-50"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
