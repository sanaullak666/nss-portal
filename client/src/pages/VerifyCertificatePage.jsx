import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Home, XCircle } from 'lucide-react';
import api from '../api/client';

export default function VerifyCertificatePage() {
  const { code } = useParams();
  const [loading, setLoading] = useState(true);
  const [certificate, setCertificate] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get(`/verify/${encodeURIComponent(code)}`)
      .then((res) => {
        if (!active) return;
        setCertificate(res.data?.certificate || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error || 'Certificate could not be verified.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6 sm:p-8 text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-10 w-auto" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-10 w-10 rounded-full" />
        </div>

        {loading ? (
          <div className="py-10">
            <div className="inline-block w-8 h-8 border-4 border-[#0F1F5C] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-500 mt-3">Verifying certificate authenticity...</p>
          </div>
        ) : certificate ? (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#0F1F5C]">Authentic NSS Certificate</h1>
            <p className="text-xs font-mono bg-slate-100 inline-block px-3 py-1 rounded-lg text-slate-700">
              {certificate.verification_code}
            </p>

            <div className="text-left bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
              <div>
                <span className="text-slate-500 font-semibold">Recipient Name:</span>{' '}
                <strong className="text-slate-900">{certificate.volunteer_name}</strong>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">Certificate Type:</span>{' '}
                <span className="inline-flex items-center gap-1 font-bold text-[#0F1F5C] uppercase">
                  <Award className="w-3.5 h-3.5" />
                  {certificate.type === 'completion'
                    ? 'NSS Volunteer Completion Certificate'
                    : 'NSS Event Participation Certificate'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-semibold">NSS Unit:</span>{' '}
                <span className="font-semibold">{certificate.unit_number}</span>
              </div>
              {certificate.event_title && (
                <div>
                  <span className="text-slate-500 font-semibold">Event:</span>{' '}
                  <span className="font-medium">{certificate.event_title}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500 font-semibold">Issued Date:</span>{' '}
                <span className="font-medium">{String(certificate.issued_on).slice(0, 10)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <XCircle className="w-9 h-9" />
            </div>
            <h1 className="text-xl font-extrabold text-red-700">Invalid Verification Code</h1>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
        )}

        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F1F5C] text-white text-xs font-bold"
          >
            <Home className="w-4 h-4" /> PU NSS Home
          </Link>
        </div>
      </div>
    </div>
  );
}
