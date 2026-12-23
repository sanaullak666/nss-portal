import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  X
} from 'lucide-react';
import notify from '../../lib/toast';
import OverlayPortal, { getFocusableElements, useIsMobile } from './OverlayPortal';

function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <h3 className="text-[17px] font-semibold text-[#172033] shrink-0">
          {title}
        </h3>
        <div className="h-px flex-1 bg-[#E2E8F0]" />
      </div>
      {children}
    </section>
  );
}

function Field({ label, value, copyable = false, muted = false, children }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!copyable || !value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      notify.success('Copied', { id: 'clipboard-copy' });
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      notify.error('Could not copy', { id: 'clipboard-err' });
    }
  };

  return (
    <div className="min-w-0">
      <div className="text-[13px] font-medium text-[#64748B] mb-0.5">{label}</div>
      {children ? (
        children
      ) : copyable && value ? (
        <button
          type="button"
          onClick={handleCopy}
          className="group inline-flex items-center gap-1.5 text-left text-[15px] font-normal text-[#172033] hover:text-[#991B1B] break-all cursor-pointer transition-colors"
          title={`Copy ${label}`}
        >
          <span>{value}</span>
          {copied ? (
            <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#94A3B8] opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
          )}
        </button>
      ) : (
        <div
          className={`text-[15px] font-normal break-words ${
            muted || !value ? 'text-[#94A3B8]' : 'text-[#172033]'
          }`}
        >
          {value || 'N/A'}
        </div>
      )}
    </div>
  );
}

function YesNoPill({ value }) {
  const isYes = String(value || '').toLowerCase() === 'yes';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
        isYes
          ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
          : 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0]'
      }`}
    >
      {isYes ? 'Yes' : 'No'}
    </span>
  );
}

function StatusBadge({ status }) {
  const s = String(status || 'Active');
  const styles =
    s === 'Selected'
      ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
      : s === 'Rejected'
      ? 'bg-red-50 text-[#B91C1C] border-red-200'
      : 'bg-amber-50 text-[#B45309] border-amber-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${styles}`}>
      {s}
    </span>
  );
}

export default function ApplicantProfileDrawer({
  open,
  applicant,
  onClose,
  onReissueCredentials,
  reissuing = false,
  formatDob,
  parseList
}) {
  const isMobile = useIsMobile();
  const panelRef = useRef(null);
  const [confirmReissue, setConfirmReissue] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [touchStartY, setTouchStartY] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const timer = requestAnimationFrame(() => {
      const focusables = getFocusableElements(panel);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        panel.focus({ preventScroll: true });
      }
    });

    const handleTabTrap = (e) => {
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusables = getFocusableElements(panelRef.current);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTabTrap);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', handleTabTrap);
    };
  }, [open]);

  if (!open) return null;

  const initials = String(applicant?.applicant_name || 'NA')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const languages = applicant ? parseList(applicant.languages_spoken) : [];
  const mediaRoles = applicant ? parseList(applicant.media_roles) : [];
  const extraSkills = applicant?.extra_curricular_skills
    ? String(applicant.extra_curricular_skills)
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const phoneClean = String(applicant?.contact_number || '').replace(/\D/g, '');
  const waNumber = phoneClean.length === 10 ? `91${phoneClean}` : phoneClean;

  const handleCopyEmail = async () => {
    if (!applicant?.email) return;
    try {
      await navigator.clipboard.writeText(applicant.email);
      notify.success('Copied', { id: 'copy-email' });
    } catch {
      notify.error('Could not copy', { id: 'copy-err' });
    }
  };

  const handleDownloadPdf = () => {
    if (!applicant) return;
    setDownloadingPdf(true);
    window.setTimeout(() => setDownloadingPdf(false), 1200);
  };

  const handleClose = () => {
    setConfirmReissue(false);
    onClose();
  };

  return (
    <OverlayPortal open={open} onEscape={handleClose}>
      <div className="fixed inset-0 z-[80] flex justify-end items-end sm:items-stretch">
        <div
          onClick={handleClose}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity"
          aria-hidden="true"
        />

        <div
          ref={panelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="applicant-drawer-title"
          onTouchStart={(e) => {
            if (isMobile) setTouchStartY(e.touches[0]?.clientY ?? null);
          }}
          onTouchEnd={(e) => {
            if (isMobile && touchStartY !== null) {
              const endY = e.changedTouches[0]?.clientY ?? touchStartY;
              if (endY - touchStartY > 90) handleClose();
              setTouchStartY(null);
            }
          }}
          className="relative z-10 w-full sm:max-w-[560px] h-[94dvh] sm:h-full bg-white border border-[#E2E8F0] rounded-t-2xl sm:rounded-l-2xl sm:rounded-tr-none shadow-2xl flex flex-col overflow-hidden nss-drawer-enter focus:outline-none"
        >
        {isMobile && (
          <div className="pt-2 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[#CBD5E1]" />
          </div>
        )}

        {/* Sticky Header */}
        <header className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] bg-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="applicant-drawer-title"
                  className="text-[20px] font-semibold text-[#172033] truncate"
                >
                  {applicant?.applicant_name || 'Applicant Profile'}
                </h2>
                {applicant?.email && (
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9] cursor-pointer"
                    title="Copy email"
                    aria-label="Copy email"
                  >
                    <Mail className="w-3.5 h-3.5" />
                  </button>
                )}
                {applicant?.contact_number && (
                  <a
                    href={`tel:${applicant.contact_number}`}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9]"
                    title="Call mobile"
                    aria-label="Call mobile"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                )}
                {waNumber && (
                  <a
                    href={`https://wa.me/${waNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#15803D] hover:bg-emerald-50"
                    title="Message on WhatsApp"
                    aria-label="Message on WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <p className="text-[13px] font-medium text-[#64748B] mt-0.5 truncate">
                <span className="font-mono">{applicant?.registration_id}</span> &middot; {applicant?.unit_number}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {applicant && <StatusBadge status={applicant.status} />}
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9] cursor-pointer transition-colors"
              aria-label="Close applicant profile"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {!applicant ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-4 w-28 bg-[#E2E8F0] rounded" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-10 bg-[#F1F5F9] rounded-lg" />
                <div className="h-10 bg-[#F1F5F9] rounded-lg" />
              </div>
            </div>
          ) : (
            <>
              <Section title="Contact">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Email" value={applicant.email} copyable />
                  <Field label="Mobile" value={applicant.contact_number} copyable />
                  <Field
                    label="Alt Mobile"
                    value={applicant.alt_contact_number || 'N/A'}
                    muted={!applicant.alt_contact_number}
                  />
                </div>
              </Section>

              <Section title="Personal">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Gender" value={applicant.gender} />
                  <Field
                    label="DOB & Age"
                    value={`${formatDob(applicant.dob) || 'N/A'}${
                      applicant.age ? ` (${applicant.age} yrs)` : ''
                    }`}
                  />
                  <Field label="Blood Group">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#B91C1C] text-xs font-semibold">
                      {applicant.blood_group || 'N/A'}
                    </span>
                  </Field>
                  <Field label="Native State" value={applicant.native_state} />
                  <div className="sm:col-span-2">
                    <Field label="Languages Spoken">
                      {languages.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {languages.map((lang) => (
                            <span
                              key={lang}
                              className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#172033]"
                            >
                              {lang}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[14px] text-[#94A3B8]">None</span>
                      )}
                    </Field>
                  </div>
                </div>
              </Section>

              <Section title="Academic">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Univ Reg No" value={applicant.univ_reg_no} copyable />
                  <Field
                    label="Course & Year"
                    value={`${applicant.course || 'N/A'} (${applicant.year_of_study || 'N/A'})`}
                  />
                  <div className="sm:col-span-2">
                    <Field label="Department" value={applicant.department} />
                  </div>
                </div>
              </Section>

              <Section title="NSS Profile">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field label="Previous NSS">
                    <YesNoPill value={applicant.is_previous_volunteer} />
                  </Field>
                  <Field label="Leadership Interest">
                    <YesNoPill value={applicant.interested_in_leadership} />
                  </Field>
                  <Field label="Interested in Media">
                    <YesNoPill value={applicant.interested_in_media || 'No'} />
                  </Field>
                  {applicant.interested_in_media === 'Yes' && (
                    <div className="sm:col-span-3">
                      <Field label="Media Roles">
                        {mediaRoles.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {mediaRoles.map((role) => (
                              <span
                                key={role}
                                className="px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#172033]"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[14px] text-[#94A3B8]">None</span>
                        )}
                      </Field>
                    </div>
                  )}
                </div>
              </Section>

              <Section title="Address">
                <div className="grid grid-cols-1 gap-4">
                  <Field label="Present Address" value={applicant.present_address} />
                  <Field label="Permanent Address" value={applicant.permanent_address} />
                </div>
              </Section>

              <Section title="Other">
                <Field label="Extra Skills">
                  {extraSkills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {extraSkills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-medium text-[#172033]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[14px] text-[#94A3B8]">None</span>
                  )}
                </Field>
              </Section>

              <Section title="Identity">
                <Field label="Aadhaar (Masked)">
                  <div className="inline-flex items-center gap-1.5 text-[15px] font-normal text-[#172033]">
                    <Lock className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>{applicant.aadhaar_masked || 'N/A'}</span>
                  </div>
                </Field>
              </Section>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        {applicant && (
          <footer className="px-5 sm:px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5 shrink-0">
            {confirmReissue && (
              <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-[#172033] font-medium">
                  Reissue password and email credentials to <strong>{applicant.email}</strong>?
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={reissuing}
                    onClick={() => setConfirmReissue(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-[#475569] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={reissuing}
                    onClick={async () => {
                      await onReissueCredentials(applicant);
                      setConfirmReissue(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#172033] text-white font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {reissuing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Confirm &amp; Email
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <a
                href={`/api/applicants/${applicant.id}/pdf`}
                onClick={handleDownloadPdf}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors"
              >
                {downloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Download PDF Receipt
              </a>

              {applicant.has_certificate && (
                <a
                  href={`/api/applicants/${applicant.id}/certificate`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#172033] text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Previous Certificate
                </a>
              )}

              {applicant.volunteer_id && (
                <button
                  type="button"
                  disabled={reissuing}
                  onClick={() => setConfirmReissue(true)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#172033] text-xs font-semibold cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {reissuing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Reissue &amp; Email Credentials
                </button>
              )}
            </div>
          </footer>
        )}
        </div>
      </div>
    </OverlayPortal>
  );
}
