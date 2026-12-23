import { useState } from 'react';
import { Download, Droplets, QrCode, RotateCw, ShieldCheck } from 'lucide-react';
import ScrambleText from '@/components/ui/scramble-text';
import { Button } from '@/components/ui/button';

export default function VolunteerIdCard({ profile }) {
  const [flipped, setFlipped] = useState(false);

  if (!profile) return null;

  const initials = String(profile.name || 'NSS')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] || '')
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-3">
      <div className="rounded-2xl overflow-hidden border border-[#E2E8F0] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.18)] bg-white">
        {/* Card Header */}
        <div className="bg-gradient-to-r from-[#091442] to-[#172033] px-5 py-3.5 text-white border-b-4 border-[#991B1B] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/images/pondilogo.png" alt="PU" className="h-7 w-auto object-contain bg-white rounded p-0.5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[12px] font-medium uppercase tracking-widest text-[#FCA5A5] truncate">
                Pondicherry University
              </div>
              <div className="text-[14px] font-semibold text-white truncate">
                NSS Volunteer Digital ID
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-full bg-white/15 hover:bg-white/25 text-[14px] font-semibold text-white cursor-pointer transition-colors shrink-0"
          >
            <RotateCw className="w-3 h-3" /> {flipped ? 'Front' : 'QR / Back'}
          </button>
        </div>

        {!flipped ? (
          <div className="p-5 space-y-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#991B1B] text-white font-semibold text-[16px] flex items-center justify-center shrink-0 shadow-xs">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[20px] font-semibold text-[#0F172A] leading-tight truncate">
                  {profile.name}
                </h2>
                <div className="text-[13px] font-mono font-medium text-[#991B1B] mt-0.5">
                  <ScrambleText text={profile.reg_code} speed={25} />
                </div>
                <div className="text-[13px] font-medium text-[#64748B] mt-0.5 truncate">
                  {profile.department}
                </div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-[13px] font-medium text-[#091442]">
                {profile.unit_number}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[13px] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
              <div>
                <span className="text-[#64748B] font-medium block text-[13px]">Course &amp; Year</span>
                <span className="text-[15px] font-normal text-[#172033]">
                  {profile.course} ({profile.year_of_study})
                </span>
              </div>
              <div className="text-right">
                <span className="text-[#64748B] font-medium block text-[13px]">Univ Reg No</span>
                <span className="text-[15px] font-normal text-[#172033]">{profile.univ_reg_no}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[#991B1B] text-[13px] font-medium">
                <Droplets className="w-3 h-3" /> Blood: {profile.blood_group || 'N/A'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#15803D] text-[13px] font-medium">
                <ShieldCheck className="w-3 h-3" /> ACTIVE VOLUNTEER
              </span>
            </div>
          </div>
        ) : (
          <div className="p-5 flex flex-col sm:flex-row items-center gap-4 bg-[#F8FAFC]">
            <div className="p-2 rounded-xl bg-white border border-[#E2E8F0] shadow-xs shrink-0">
              <img
                src="/api/volunteer/profile/id-card/qr"
                alt="NSS ID Verification QR"
                className="w-28 h-28 object-contain"
              />
            </div>
            <div className="space-y-1.5 text-center sm:text-left min-w-0">
              <div className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#091442]">
                <QrCode className="w-3.5 h-3.5 text-[#991B1B]" /> Scan to Verify Volunteer
              </div>
              <p className="text-[13px] font-medium text-[#64748B] leading-relaxed">
                Coordinators and officials can scan this QR code to verify your active Pondicherry University NSS enrollment.
              </p>
              <div className="text-[13px] font-medium text-[#991B1B] pt-1">
                &ldquo;Not Me, But You&rdquo;
              </div>
            </div>
          </div>
        )}

        <div className="px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between gap-2">
          <span className="text-[13px] font-medium text-[#64748B]">Official Digital ID</span>
          <Button asChild variant="primary" size="sm" className="gap-1.5">
            <a href="/api/volunteer/profile/id-card/pdf">
              <Download className="w-3.5 h-3.5" /> Download ID Card (PDF)
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
