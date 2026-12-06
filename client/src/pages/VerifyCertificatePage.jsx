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
      <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(17,24,39,0.05)] border border-[#111827]/10 p-6 sm:p-8 text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-10 w-auto" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-10 w-10 rounded-full" />
        </div>

        {loading ? (
          <div className="py-10">
            <div className="inline-block w-8 h-8 border-4 border-[#0F1F5C] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-[#6B7487] mt-3">Verifying certificate authenticity</p>
          </div>
        ) : certificate ? (
          <div className="space-y-4">
            <div className="w-12 h-12 mx-auto rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <h1 className="text-2xl font-semibold text-[#111827]">Verified NSS Certificate</h1>
            <p className="text-xs font-mono tabular-nums bg-[#ECEFF4] inline-block px-3 py-1 rounded-md text-[#111827]">
              {certificate.verification_code}
            </p>

            <div className="text-left bg-[#F5F7FA] rounded-xl border border-[#111827]/10 p-4 space-y-2 text-sm">
              <div>
                <span className="text-[#6B7487]">Recipient:</span>{' '}
                <strong className="font-medium text-[#111827]">{certificate.volunteer_name}</strong>
              </div>
              <div>
                <span className="text-[#6B7487]">Certificate Type:</span>{' '}
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F1F5C]">
                  <Award className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} />
                  {certificate.type === 'completion'
                    ? 'NSS Volunteer Completion Certificate'
                    : 'NSS Event Participation Certificate'}
                </span>
              </div>
              <div>
                <span className="text-[#6B7487]">NSS Unit:</span>{' '}
                <span className="font-mono text-xs font-medium">{certificate.unit_number}</span>
              </div>
              {certificate.event_title && (
                <div>
                  <span className="text-[#6B7487]">Event:</span>{' '}
                  <span className="font-medium">{certificate.event_title}</span>
                </div>
              )}
              <div>
                <span className="text-[#6B7487]">Issued Date:</span>{' '}
                <span className="font-medium tabular-nums">{String(certificate.issued_on).slice(0, 10)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-12 h-12 mx-auto rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
              <XCircle className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <h1 className="text-xl font-semibold text-[#B91C1C]">Invalid Verification Code</h1>
            <p className="text-sm text-[#4B5565]">{error}</p>
          </div>
        )}

        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium transition-colors duration-150"
          >
            <Home className="w-4 h-4" strokeWidth={1.5} /> PU NSS Home
          </Link>
        </div>
      </div>
    </div>
  );
}
