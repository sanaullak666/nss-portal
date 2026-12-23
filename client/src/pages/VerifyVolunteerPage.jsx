import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Droplets, ShieldCheck, XCircle } from 'lucide-react';
import api from '../api/client';
import LoadingIndicator from '../components/ui/LoadingIndicator';
import ScrambleText from '@/components/ui/scramble-text';
import { Button } from '@/components/ui/button';

export default function VerifyVolunteerPage() {
  const { regCode } = useParams();
  const [loading, setLoading] = useState(true);
  const [volunteer, setVolunteer] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get(`/verify-volunteer/${encodeURIComponent(regCode)}`)
      .then((res) => {
        if (active && res.data?.valid) setVolunteer(res.data.volunteer);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error || 'Volunteer ID could not be verified.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [regCode]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingIndicator label="Verifying NSS Volunteer ID..." size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] overflow-hidden">
        <div className="bg-gradient-to-br from-[#091442] to-[#172033] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div>
            <div className="text-[13px] font-medium uppercase tracking-widest text-[#FCA5A5]">
              Pondicherry University NSS
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-bold mt-0.5">Volunteer ID Verification</h1>
          </div>
          <ShieldCheck className="w-6 h-6 text-[#FCA5A5]" />
        </div>

        <div className="p-6 space-y-4">
          {volunteer ? (
            <>
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                Verified Active NSS Volunteer
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-[15px]">
                <div>
                  <span className="text-[13px] font-medium text-[#64748B] block">Full Name</span>
                  <span className="font-semibold text-[#0F172A] text-[17px]">{volunteer.name}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-[13px] font-medium text-[#64748B] block">Registration ID</span>
                    <ScrambleText text={volunteer.reg_code} speed={25} className="font-semibold text-[#991B1B]" />
                  </div>
                  <div>
                    <span className="text-[13px] font-medium text-[#64748B] block">NSS Unit</span>
                    <span className="font-medium text-[#0F172A]">{volunteer.unit_number}</span>
                  </div>
                </div>
                <div>
                  <span className="text-[13px] font-medium text-[#64748B] block">Department &amp; Course</span>
                  <span className="text-[#172033]">
                    {volunteer.department} · {volunteer.course} ({volunteer.year_of_study})
                  </span>
                </div>
                {volunteer.blood_group && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[#991B1B] text-[13px] font-medium">
                    <Droplets className="w-3.5 h-3.5" /> Blood Group: {volunteer.blood_group}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#991B1B] text-[13px] font-medium">
              <XCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <Button asChild variant="primary" size="md" className="w-full">
            <Link to="/">Back to NSS PU Portal</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
