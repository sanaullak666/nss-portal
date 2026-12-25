import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  FileText,
  GraduationCap,
  HeartHandshake,
  Layers,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react';
import api from '../api/client';
import useAutoRefresh from '../hooks/useAutoRefresh';
import { Button } from '@/components/ui/button';

const FAQS = [
  {
    q: 'How is my NSS Unit assigned during registration?',
    a: 'Your NSS Unit (UNIT 1, UNIT 2, UNIT 5, or UNIT 6) is automatically mapped from the Pondicherry University department or centre you select in the registration form.'
  },
  {
    q: 'What documents do I need if I was previously an NSS volunteer?',
    a: 'If you select Yes for previous NSS volunteer experience, upload your supporting NSS certificate in PDF, JPG, JPEG, or PNG format (maximum size 150 KB).'
  },
  {
    q: 'How do I check my application selection status or re-download my slip?',
    a: 'Visit the Track Status page and enter your Registration ID along with your Date of Birth to inspect review status and download your registration receipt PDF.'
  },
  {
    q: 'When can selected volunteers apply for On-Duty (OD) leave?',
    a: 'Volunteers can apply through the Volunteer Dashboard under On-Duty (OD) only when an administrator opens an OD window for an event and your attendance is officially verified as PRESENT.'
  }
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Submit Enrollment Form',
    desc: 'Fill in personal, academic, and address details. Your department automatically assigns your campus NSS Unit.'
  },
  {
    num: '02',
    title: 'Track Selection Status',
    desc: 'Download your Registration Slip PDF immediately and monitor Pending, Shortlisted, or Selected status online.'
  },
  {
    num: '03',
    title: 'Participate & Claim OD',
    desc: 'Sign up for unit events, verify attendance on campus, and submit On-Duty (OD) applications during active windows.'
  },
  {
    num: '04',
    title: 'Earn Hours & Certificates',
    desc: 'Accumulate verified service hours toward university recognition with QR-verifiable digital certificates.'
  }
];

export default function HomePage() {
  const navigate = useNavigate();
  const currentYear = new Date().getFullYear();

  const [constants, setConstants] = useState(null);
  const [acceptingRegistrations, setAcceptingRegistrations] = useState(true);
  const [registrationYear, setRegistrationYear] = useState(currentYear);
  const [registrationBatch, setRegistrationBatch] = useState(`${currentYear}-${currentYear + 2}`);
  const [legacyClaimOpen, setLegacyClaimOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [activeUnit, setActiveUnit] = useState('UNIT 1');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [verifyCode, setVerifyCode] = useState('');

  const loadConstants = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const res = await api.get('/constants', { background: silent });
        const dataConstants = res.data?.constants || null;
        setConstants(dataConstants);
        setAcceptingRegistrations(Boolean(res.data?.acceptingRegistrations));
        if (res.data?.registrationStartYear) {
          setRegistrationYear(Number(res.data.registrationStartYear));
        }
        if (res.data?.registrationBatch) {
          setRegistrationBatch(String(res.data.registrationBatch));
        }
        setLegacyClaimOpen(res.data?.legacyClaimOpen !== false);
        if (dataConstants?.UNITS?.length && !silent) {
          setActiveUnit(dataConstants.UNITS[0]);
        }
      } catch {
        // Ignore silent refresh failures
      } finally {
        if (!silent) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadConstants();
  }, [loadConstants]);

  useAutoRefresh(() => loadConstants({ silent: true }), { publicFocusOnly: true });

  const units = useMemo(() => constants?.UNITS || ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'], [constants]);
  const unitDepartments = useMemo(() => {
    if (!constants?.DEPARTMENT_UNIT_MAP) return [];
    return constants.DEPARTMENT_UNIT_MAP[activeUnit] || [];
  }, [constants, activeUnit]);

  const totalDepartments = constants?.DEPARTMENTS?.length || 0;
  const totalCourses = constants?.COURSES?.length || 0;

  const handleVerifySubmit = (e) => {
    e.preventDefault();
    const cleaned = verifyCode.trim();
    if (!cleaned) return;
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="space-y-12 pb-12">
      {/* HERO SECTION */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-9">
        <div className="rounded-3xl bg-[#091442] text-white border border-white/10 shadow-[0_18px_45px_-12px_rgba(9,20,66,0.35)] overflow-hidden">
          {/* Thin NSS Red Accent Strip */}
          <div className="h-1 w-full bg-[#991B1B]" />

          <div className="p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-[1.25fr_0.9fr] gap-8 lg:gap-10 items-center">
            {/* Left Copy & Primary CTAs */}
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl shadow-xs">
                  <img
                    src="/images/pondilogo.png"
                    alt="Pondicherry University Logo"
                    className="h-7 sm:h-8 w-auto object-contain"
                  />
                  <img
                    src="/images/40yearslogo.jpg"
                    alt="Pondicherry University 40 Years Logo"
                    className="h-7 sm:h-8 w-auto object-contain rounded"
                  />
                  <img
                    src="/images/nsslogo.jpg"
                    alt="National Service Scheme Logo"
                    className="h-7 sm:h-8 w-7 sm:w-8 object-contain rounded-full"
                  />
                </div>

                {!loading && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-medium border ${
                      acceptingRegistrations
                        ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                        : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        acceptingRegistrations ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    {acceptingRegistrations
                      ? `Volunteer Enrollment Open (${registrationYear} · Batch ${registrationBatch})`
                      : 'Enrollment Window Currently Closed'}
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-red-200">
                  National Service Scheme &middot; Pondicherry University
                </p>
                <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight leading-[1.2] text-white">
                  Serving Campus &amp; Community Under One Digital Wing
                </h1>
                <p className="text-[15px] text-slate-300 leading-relaxed max-w-xl">
                  Official NSS Volunteer Management System for Pondicherry University &mdash; apply
                  to your department&apos;s NSS Unit, track selection status, verify event attendance,
                  submit On-Duty (OD) requests, and validate service certificates.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {acceptingRegistrations ? (
                  <>
                    <Button asChild variant="primary" size="md" className="gap-2">
                      <Link to="/register">
                        Register Application
                        <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                      </Link>
                    </Button>

                    {legacyClaimOpen && (
                      <Button
                        asChild
                        variant="secondary"
                        size="md"
                        className="gap-2 bg-white/10 hover:bg-white/15 text-white border-white/25"
                      >
                        <Link to="/register?mode=legacy">
                          <Award className="w-4 h-4" strokeWidth={1.75} />
                          Already have NSS PU UID
                        </Link>
                      </Button>
                    )}

                    <Button
                      asChild
                      variant="secondary"
                      size="md"
                      className="gap-2 bg-white/10 hover:bg-white/15 text-white border-white/20"
                    >
                      <Link to="/track-registration">
                        <Search className="w-4 h-4" strokeWidth={1.75} />
                        Track Application
                      </Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <Button asChild variant="primary" size="md" className="gap-2">
                      <Link to="/track-registration">
                        <Search className="w-4 h-4" strokeWidth={1.75} />
                        Track Application
                      </Link>
                    </Button>

                    {legacyClaimOpen && (
                      <Button
                        asChild
                        variant="secondary"
                        size="md"
                        className="gap-2 bg-white/10 hover:bg-white/15 text-white border-white/25"
                      >
                        <Link to="/register?mode=legacy">
                          <Award className="w-4 h-4" strokeWidth={1.75} />
                          Already have NSS PU UID
                        </Link>
                      </Button>
                    )}
                  </>
                )}

                <Button
                  asChild
                  variant="ghost"
                  size="md"
                  className="gap-2 text-slate-200 hover:text-white hover:bg-white/10"
                >
                  <Link to="/login">
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                    Portal Login
                  </Link>
                </Button>
              </div>
            </div>

            {/* Right Bento Panel: Institutional Snapshot & Quick Certificate Check */}
            <div className="space-y-4">
              <div className="rounded-2xl bg-white/[0.07] border border-white/15 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium uppercase tracking-wider text-slate-300">
                    Campus Wing Overview
                  </span>
                  <span className="text-[13px] font-medium px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 whitespace-nowrap shrink-0">
                    Not Me, But You
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="text-xl sm:text-2xl font-bold tabular-nums text-white">
                      {units.length}
                    </div>
                    <div className="text-[13px] font-medium text-slate-300 mt-0.5">NSS Units</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="text-xl sm:text-2xl font-bold tabular-nums text-white">
                      {totalDepartments || '--'}
                    </div>
                    <div className="text-[13px] font-medium text-slate-300 mt-0.5">Departments</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.07] border border-white/10 p-3">
                    <div className="text-xl sm:text-2xl font-bold tabular-nums text-white">
                      {totalCourses || '--'}
                    </div>
                    <div className="text-[13px] font-medium text-slate-300 mt-0.5">Programmes</div>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
                    <QrCode className="w-4 h-4 text-red-300 shrink-0" />
                    <span>Verify NSS Certificate</span>
                  </div>
                  <form onSubmit={handleVerifySubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Enter certificate code..."
                      aria-label="Certificate verification code"
                      className="flex-1 min-w-0 min-h-[44px] sm:min-h-[36px] rounded-full bg-white/10 border border-white/20 px-4 text-[16px] sm:text-[15px] text-white placeholder-slate-400 focus:outline-none focus:border-white/50 focus:bg-white/15"
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={!verifyCode.trim()}
                      className="shrink-0 text-[#091442] border-white"
                    >
                      Verify
                    </Button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CORE SERVICES BENTO GRID */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="text-[13px] font-medium uppercase tracking-wider text-[#991B1B]">
              Digital Services
            </span>
            <h2 className="text-[20px] font-semibold text-[#172033] mt-1">
              Everything Managed in One University Portal
            </h2>
          </div>
          <p className="text-[15px] text-[#64748B] max-w-md">
            Built for Pondicherry University students, unit leaders, and NSS administrators.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            to="/register"
            className="group bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] hover:border-[#991B1B]/40 p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center">
                <FileText className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033] group-hover:text-[#991B1B] transition-colors">
                  Volunteer Enrollment
                </h3>
                <p className="text-[13px] font-medium text-[#646D67] mt-1 leading-relaxed">
                  Online admission form with instant unit assignment, experience upload, and PDF slip.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#991B1B]">
              Open Registration <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            to="/track-registration"
            className="group bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] hover:border-[#0F1F5C]/40 p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] flex items-center justify-center">
                <Search className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033] group-hover:text-[#0F1F5C] transition-colors">
                  Application Tracking
                </h3>
                <p className="text-[13px] font-medium text-[#646D67] mt-1 leading-relaxed">
                  Check selection status anytime with your Registration ID and download your official receipt.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#0F1F5C]">
              Track Status <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            to="/login"
            className="group bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] hover:border-emerald-700/40 p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-[#15803D] border border-emerald-200 flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033] group-hover:text-[#15803D] transition-colors">
                  Events, Attendance &amp; OD
                </h3>
                <p className="text-[13px] font-medium text-[#646D67] mt-1 leading-relaxed">
                  Sign in to mark campus check-in attendance and apply for On-Duty windows on attended events.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#15803D]">
              Sign In to Portal <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            to="/login"
            className="group bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] hover:border-amber-600/40 p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-full bg-amber-50 text-[#D97706] border border-amber-200 flex items-center justify-center">
                <Award className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033] group-hover:text-[#B45309] transition-colors">
                  Hours &amp; Certificates
                </h3>
                <p className="text-[13px] font-medium text-[#646D67] mt-1 leading-relaxed">
                  Verified service hour logs and QR-backed NSS certificates for eligible volunteers.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#B45309]">
              Access Dashboard <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </section>

      {/* INTERACTIVE CAMPUS UNIT & DEPARTMENT DIRECTORY */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#ECEEEB] pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wider text-[#991B1B]">
                <Layers className="w-3.5 h-3.5" /> Campus Unit Directory
              </div>
              <h2 className="text-[20px] font-semibold text-[#172033] mt-1">
                Pondicherry University Departments Mapped by NSS Unit
              </h2>
              <p className="text-[13px] font-medium text-[#64748B] mt-1">
                Select a unit below to confirm which NSS Unit corresponds to your academic department.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {units.map((unit) => {
                const isActive = activeUnit === unit;
                const count = constants?.DEPARTMENT_UNIT_MAP?.[unit]?.length || 0;
                return (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setActiveUnit(unit)}
                    className={`px-3.5 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-colors border ${
                      isActive
                        ? 'bg-[#091442] text-white border-[#091442]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#172033]'
                    }`}
                  >
                    {unit}
                    {count > 0 && (
                      <span
                        className={`ml-1.5 text-[13px] font-medium ${
                          isActive ? 'text-slate-300' : 'text-[#64748B]'
                        }`}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[...Array(6)].map((_, idx) => (
                <div key={idx} className="h-11 rounded-xl nss-skeleton" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {unitDepartments.map((dept) => (
                <div
                  key={dept}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[15px] text-[#172033]"
                >
                  <Building2 className="w-4 h-4 text-[#0F1F5C] shrink-0" strokeWidth={1.6} />
                  <span className="leading-snug">{dept}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ENROLLMENT & SERVICE JOURNEY */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        <div>
          <span className="text-[13px] font-medium uppercase tracking-wider text-[#991B1B]">
            Volunteer Journey
          </span>
          <h2 className="text-[20px] font-semibold text-[#172033] mt-1">
            From Application to Community Impact
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.num}
              className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 space-y-3"
            >
              <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-[13px] font-medium">
                STEP {step.num}
              </div>
              <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033]">{step.title}</h3>
              <p className="text-[15px] text-[#646D67] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* NSS OBJECTIVES & FAQ SPLIT EDITORIAL */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[0.95fr_1.15fr] gap-6 items-start">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-6 sm:p-7 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-[13px] font-medium">
            <HeartHandshake className="w-3.5 h-3.5" /> NSS Core Objectives
          </div>
          <h2 className="text-[20px] font-semibold tracking-[-0.03em] text-[#172033]">
            Personality Development Through Community Service
          </h2>
          <p className="text-[15px] text-[#646D67] leading-relaxed">
            The National Service Scheme at Pondicherry University engages students in meaningful
            campus outreach, environmental conservation, literacy drives, blood donation camps, and
            rural immersion programmes.
          </p>

          <ul className="space-y-3 text-[15px] text-[#172033]">
            {[
              { icon: Users, text: 'Connect academic knowledge with real community needs' },
              { icon: GraduationCap, text: 'Build leadership, teamwork, and civic responsibility' },
              { icon: CheckCircle2, text: 'Transparent attendance verification and hour tracking' },
              { icon: Sparkles, text: 'Streamlined On-Duty (OD) approvals tied to real attendance' }
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-2.5">
                <Icon className="w-4 h-4 text-[#991B1B] mt-0.5 shrink-0" strokeWidth={1.75} />
                <span className="text-[15px] text-[#475569]">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-6 sm:p-7 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
          <div>
            <span className="text-[13px] font-medium uppercase tracking-wider text-[#0F1F5C]">
              Frequently Asked Questions
            </span>
            <h2 className="text-[20px] font-semibold tracking-[-0.03em] text-[#172033] mt-1">
              Quick Answers for Students
            </h2>
          </div>

          <div className="divide-y divide-[#ECEEEB] border-t border-[#ECEEEB]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q} className="py-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span className="text-[15px] font-semibold text-[#172033]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#64748B] shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-[#991B1B]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-[15px] text-[#646D67] leading-relaxed pr-6">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BOTTOM CALL TO ACTION */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="rounded-[22px] bg-[#FDFDFC] border border-[#E3E7E4] p-6 sm:p-8 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <h2 className="text-[20px] font-semibold text-[#172033]">
              Ready to Join Pondicherry University NSS?
            </h2>
            <p className="text-[15px] text-[#64748B]">
              {acceptingRegistrations
                ? 'Complete your online volunteer application in a few minutes and download your registration slip.'
                : 'Registrations are currently closed, or sign in with your existing NSS PU portal credentials.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {acceptingRegistrations && (
              <Button asChild variant="primary" size="md" className="gap-2">
                <Link to="/register">
                  Register Application <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
            )}
            {legacyClaimOpen && (
              <Button
                asChild
                variant={acceptingRegistrations ? 'secondary' : 'primary'}
                size="md"
                className="gap-2"
              >
                <Link to="/register?mode=legacy">
                  <Award className="w-4 h-4" />
                  Already have NSS PU UID
                </Link>
              </Button>
            )}
            <Button asChild variant="secondary" size="md">
              <Link to="/login">Portal Login</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
