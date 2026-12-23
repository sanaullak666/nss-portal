import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Home, XCircle } from 'lucide-react';
import api from '../api/client';
import LoadingIndicator from '../components/ui/LoadingIndicator';
import StatusBadge from '../components/ui/StatusBadge';
import ScrambleText from '@/components/ui/scramble-text';
import { Button } from '@/components/ui/button';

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
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-6 sm:p-8 text-center">
        <div className="inline-flex items-center justify-center gap-3 mb-5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <img src="/images/pondilogo.png" alt="Pondicherry University" className="h-9 w-auto" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-9 w-9 rounded-full" />
        </div>

        {loading ? (
          <LoadingIndicator label="Verifying certificate authenticity..." />
        ) : certificate ? (
          <div className="space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-bold text-[#0F172A]">Verified NSS Certificate</h1>
            <StatusBadge tone="brand" className="font-mono tabular-nums px-3 py-1">
              <ScrambleText text={certificate.verification_code} speed={25} />
            </StatusBadge>

            <div className="text-left bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4 space-y-2.5 text-[15px]">
              <div>
                <span className="text-[#64748B]">Recipient:</span>{' '}
                <strong className="font-semibold text-[#0F172A]">{certificate.volunteer_name}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">Certificate Type:</span>{' '}
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F1F5C]">
                  <Award className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} />
                  {certificate.type === 'completion'
                    ? 'NSS Volunteer Completion Certificate'
                    : 'NSS Event Participation Certificate'}
                </span>
              </div>
              <div>
                <span className="text-[#64748B]">NSS Unit:</span>{' '}
                <span className="text-[15px] font-medium text-[#0F1F5C]">{certificate.unit_number}</span>
              </div>
              {certificate.event_title && (
                <div>
                  <span className="text-[#64748B]">Event:</span>{' '}
                  <span className="text-[#0F172A]">{certificate.event_title}</span>
                </div>
              )}
              <div>
                <span className="text-[#64748B]">Issued Date:</span>{' '}
                <span className="tabular-nums text-[#0F172A]">{String(certificate.issued_on).slice(0, 10)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center">
              <XCircle className="w-6 h-6" strokeWidth={1.5} />
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-bold text-[#C81E2B]">Invalid Verification Code</h1>
            <p className="text-[15px] text-[#475569]">{error}</p>
          </div>
        )}

        <div className="mt-6">
          <Button asChild variant="primary" size="md" className="gap-2">
            <Link to="/">
              <Home className="w-4 h-4" strokeWidth={1.5} /> PU NSS Home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
