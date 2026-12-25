import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Award, Check, CheckCircle2, Lock, Search, UserCheck } from 'lucide-react';
import api, { fetchCsrfToken } from '../api/client';
import useAutoRefresh from '../hooks/useAutoRefresh';
import notify from '../lib/toast';
import AlertBanner from '../components/ui/AlertBanner';
import ChoiceGroup from '../components/ui/ChoiceGroup';
import ConfirmationModal from '../components/ui/ConfirmationModal';
import FieldLabel from '../components/ui/FieldLabel';
import FileDropzone from '../components/ui/FileDropzone';
import FloatingInput from '../components/ui/FloatingInput';
import FormSkeleton from '../components/ui/FormSkeleton';
import LegacyUidClaimFlow from '../components/register/LegacyUidClaimFlow';
import ModernCheckbox from '../components/ui/ModernCheckbox';
import ModernDatePicker from '../components/ui/ModernDatePicker';
import ModernSelect from '../components/ui/ModernSelect';
import ModernTextarea from '../components/ui/ModernTextarea';
import { Button } from '@/components/ui/button';

const INITIAL_FORM = {
  applicant_name: '',
  univ_reg_no: '',
  email: '',
  contact_number: '',
  alt_contact_number: '',
  gender: '',
  dob: '',
  age: '',
  blood_group: '',
  aadhaar_number: '',
  native_state: '',
  department: '',
  course: '',
  year_of_study: '',
  unit_number: '',
  present_address: '',
  permanent_address: '',
  is_same_address: false,
  languages_spoken: [],
  is_previous_volunteer: 'No',
  interested_in_media: 'No',
  media_roles: [],
  extra_curricular_skills: '',
  interested_in_leadership: '',
  declaration_accepted: false
};

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialUidParam = searchParams.get('uid') || '';
  const [registrationMode, setRegistrationMode] = useState(
    searchParams.get('mode') === 'legacy' || Boolean(initialUidParam) ? 'legacy' : 'new'
  );

  useEffect(() => {
    if (searchParams.get('mode') === 'legacy' || searchParams.get('uid')) {
      setRegistrationMode('legacy');
    }
  }, [searchParams]);
  const [constants, setConstants] = useState(null);
  const [acceptingRegistrations, setAcceptingRegistrations] = useState(true);
  const [registrationYear, setRegistrationYear] = useState(() => new Date().getFullYear());
  const [registrationBatch, setRegistrationBatch] = useState(() => {
    const y = new Date().getFullYear();
    return `${y}-${y + 2}`;
  });
  const [legacyClaimOpen, setLegacyClaimOpen] = useState(true);
  const [loadingConstants, setLoadingConstants] = useState(true);
  const [form, setForm] = useState(INITIAL_FORM);
  const [certificateFile, setCertificateFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState([]);
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const loadConstants = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await api.get('/constants', { background: silent });
      setConstants(res.data.constants);
      setAcceptingRegistrations(Boolean(res.data.acceptingRegistrations));
      if (res.data?.registrationStartYear) {
        setRegistrationYear(Number(res.data.registrationStartYear));
      }
      if (res.data?.registrationBatch) {
        setRegistrationBatch(String(res.data.registrationBatch));
      }
      const claimOpen = res.data?.legacyClaimOpen !== false;
      setLegacyClaimOpen(claimOpen);
      if (!claimOpen && !silent) {
        setRegistrationMode((prev) => (prev === 'legacy' ? 'new' : prev));
      }
    } catch {
      if (!silent) {
        setGeneralError('Unable to load registration form configuration. Please refresh the page.');
      }
    } finally {
      if (!silent) setLoadingConstants(false);
    }
  }, []);

  useEffect(() => {
    fetchCsrfToken().catch(() => {});
    loadConstants();
  }, [loadConstants]);

  useAutoRefresh(() => loadConstants({ silent: true }), {
    publicFocusOnly: true,
    enabled: !submitting && !confirmSubmitOpen
  });

  const fieldErrors = useMemo(() => {
    const map = {};
    for (const err of errors) {
      if (err.param && !map[err.param]) {
        map[err.param] = err.msg;
      }
    }
    return map;
  }, [errors]);

  const departmentGroups = useMemo(() => {
    if (!constants?.DEPARTMENT_UNIT_MAP) return [];
    return Object.entries(constants.DEPARTMENT_UNIT_MAP);
  }, [constants]);

  const calculateAgeFromDob = (dobStr) => {
    if (!dobStr) return '';
    const dob = new Date(dobStr);
    if (Number.isNaN(dob.getTime())) return '';
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
      age -= 1;
    }
    return age >= 0 ? String(age) : '';
  };

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => {
      const next = { ...prev };

      if (type === 'checkbox') {
        next[name] = checked;
        if (name === 'is_same_address' && checked) {
          next.permanent_address = prev.present_address;
        }
        return next;
      }

      let processedValue = value;
      if (name === 'univ_reg_no') {
        processedValue = value.toUpperCase();
      }
      next[name] = processedValue;

      if (name === 'present_address' && prev.is_same_address) {
        next.permanent_address = processedValue;
      }

      if (name === 'dob') {
        next.age = calculateAgeFromDob(processedValue);
      }

      if (name === 'department' && constants?.DEPARTMENT_UNIT_MAP) {
        let mapped = '';
        for (const [unit, depts] of Object.entries(constants.DEPARTMENT_UNIT_MAP)) {
          if (depts.includes(processedValue)) {
            mapped = unit;
            break;
          }
        }
        next.unit_number = mapped;
      }

      if (name === 'is_previous_volunteer' && processedValue !== 'Yes') {
        setCertificateFile(null);
        setFileError('');
      }

      if (name === 'interested_in_media' && processedValue !== 'Yes') {
        next.media_roles = [];
      }

      return next;
    });
  };

  const toggleArrayItem = (field, item) => {
    setForm((prev) => {
      const current = prev[field] || [];
      const exists = current.includes(item);
      return {
        ...prev,
        [field]: exists ? current.filter((x) => x !== item) : [...current, item]
      };
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setFileError('');
    if (!file) {
      setCertificateFile(null);
      return;
    }
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setFileError('Invalid file type. Only PDF and Image files (JPG, JPEG, PNG) are allowed.');
      e.target.value = '';
      setCertificateFile(null);
      return;
    }
    if (file.size > 150 * 1024) {
      setFileError(
        `File size exceeds maximum limit of 150 KB. Selected file size: ${(file.size / 1024).toFixed(1)} KB.`
      );
      e.target.value = '';
      setCertificateFile(null);
      return;
    }
    setCertificateFile(file);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrors([]);
    setGeneralError('');

    if (form.is_previous_volunteer === 'Yes' && !certificateFile) {
      const msg = 'Certificate upload is required for previous NSS volunteers.';
      setErrors([{ param: 'certificate', msg }]);
      notify.warning(msg);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setConfirmSubmitOpen(true);
  };

  const performSubmit = async () => {
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('applicant_name', form.applicant_name.trim());
      fd.append('univ_reg_no', form.univ_reg_no.trim().toUpperCase());
      fd.append('email', form.email.trim());
      fd.append('contact_number', form.contact_number.trim());
      if (form.alt_contact_number.trim()) {
        fd.append('alt_contact_number', form.alt_contact_number.trim());
      }
      fd.append('gender', form.gender);
      fd.append('dob', form.dob);
      fd.append('age', form.age);
      fd.append('blood_group', form.blood_group);
      fd.append('aadhaar_number', form.aadhaar_number.trim());
      fd.append('native_state', form.native_state);
      fd.append('department', form.department);
      fd.append('course', form.course);
      fd.append('year_of_study', form.year_of_study);
      fd.append('unit_number', form.unit_number);
      fd.append('present_address', form.present_address);
      fd.append('permanent_address', form.permanent_address);
      fd.append('is_same_address', form.is_same_address ? '1' : '0');
      fd.append('languages_spoken', JSON.stringify(form.languages_spoken));
      fd.append('is_previous_volunteer', form.is_previous_volunteer);
      fd.append('interested_in_media', form.interested_in_media);
      fd.append('media_roles', JSON.stringify(form.interested_in_media === 'Yes' ? form.media_roles : []));
      if (form.extra_curricular_skills.trim()) {
        fd.append('extra_curricular_skills', form.extra_curricular_skills.trim());
      }
      fd.append('interested_in_leadership', form.interested_in_leadership);
      fd.append('declaration_accepted', form.declaration_accepted ? '1' : '');

      if (form.is_previous_volunteer === 'Yes' && certificateFile) {
        fd.append('certificate', certificateFile);
      }

      const res = await api.post('/register', fd);

      if (res.data?.success && res.data?.registrationId) {
        setConfirmSubmitOpen(false);
        notify.success('Registration submitted');
        navigate(`/success/${res.data.registrationId}`, {
          state: { registration: res.data.registration }
        });
      }
    } catch (err) {
      setConfirmSubmitOpen(false);
      const data = err.response?.data;
      if (data?.acceptingRegistrations === false) {
        setAcceptingRegistrations(false);
      }
      if (Array.isArray(data?.errors) && data.errors.length > 0) {
        setErrors(data.errors);
        notify.error(data.errors[0]?.msg || 'Please review highlighted validation errors.');
      } else {
        const rawMsg = data?.error || 'An error occurred while submitting your registration.';
        const isCsrfCookieIssue =
          err.response?.status === 403 && String(rawMsg).toLowerCase().includes('csrf');
        const msg = isCsrfCookieIssue
          ? 'Security session cookie could not be verified. Please ensure cookies are enabled (or open this link in Chrome/Safari instead of an in-app browser), refresh the page, and submit again.'
          : rawMsg;
        setGeneralError(msg);
        notify.error(msg);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingConstants) {
    return <FormSkeleton sections={2} showSidebar />;
  }

  const inputClass = (field) =>
    `w-full rounded-lg border px-3.5 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white transition focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? 'border-red-500 focus:ring-red-200'
        : 'border-[#CBD5E1] focus:border-[#0F1F5C] focus:ring-[#0F1F5C]/15'
    }`;

  const hasDuplicateError = errors.some((e) => e.msg && e.msg.toLowerCase().includes('already exists'));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      {/* V14 Editorial Crimson Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#7F1D1D] text-white p-6 sm:p-8 shadow-[0_14px_34px_-6px_rgba(153,27,27,0.35)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3.5 max-w-2xl">
            <div className="inline-flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-full shadow-xs">
              <img
                src="/images/pondilogo.png"
                alt="Pondicherry University Logo"
                className="h-7 w-auto object-contain"
              />
              <img
                src="/images/40yearslogo.jpg"
                alt="40 Years Celebration Logo"
                className="h-7 w-auto object-contain rounded"
              />
              <img
                src="/images/nsslogo.jpg"
                alt="NSS Logo"
                className="h-7 w-7 object-contain rounded-full"
              />
            </div>

            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 border border-white/25 text-white text-[13px] font-medium tracking-wide uppercase">
                National Service Scheme &middot; Pondicherry University Wing
              </span>
            </div>

            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-white">
              NSS Volunteer Registration {registrationYear}
            </h1>
            <div className="text-[13px] font-medium text-white/90">
              Active Enrollment Batch: <span className="font-semibold">{registrationBatch}</span>
            </div>

            <p className="text-white/85 text-[15px] leading-relaxed">
              Not Me, But You &mdash; Apply to join Pondicherry University&apos;s campus community
              service wing. Your department automatically maps to its assigned NSS Unit.
            </p>
          </div>

          <div className="w-full lg:w-[340px] shrink-0 rounded-2xl bg-white/12 border border-white/20 p-5 space-y-3">
            <div className="text-[17px] font-semibold text-white">Enrollment Highlights</div>
            <div className="space-y-2.5 text-[15px] text-white/90">
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-medium px-2 py-0.5 rounded-full bg-white/20 text-white shrink-0">01</span>
                <span>Automatic Unit assignment by Department</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-medium px-2 py-0.5 rounded-full bg-white/20 text-white shrink-0">02</span>
                <span>Instant printable PDF Registration Slip</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-medium px-2 py-0.5 rounded-full bg-white/20 text-white shrink-0">03</span>
                <span>Track selection &amp; portal access anytime</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      {legacyClaimOpen && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="text-[16px] font-semibold text-[#172033]">
                Already have a PU NSS UID? (2026–2028 Batch)
              </div>
              <p className="text-[13px] font-medium text-[#64748B]">
                Existing 2026–2028 volunteers can verify their UID and apply for portal access anytime — even if new applications are closed.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant={registrationMode === 'legacy' ? 'secondary' : 'primary'}
            size="md"
            onClick={() => setRegistrationMode((prev) => (prev === 'legacy' ? 'new' : 'legacy'))}
            className="shrink-0"
          >
            {registrationMode === 'legacy' ? 'Back to New Application' : 'Already Have a PU NSS UID?'}
          </Button>
        </div>
      )}

      {registrationMode === 'legacy' && legacyClaimOpen ? (
        <LegacyUidClaimFlow
          constants={constants}
          initialUid={initialUidParam}
          onBack={() => setRegistrationMode('new')}
        />
      ) : (
        <div className={acceptingRegistrations ? 'grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-7 items-start' : 'max-w-3xl mx-auto'}>
        {/* Left Sidebar: Section Guide & Track Card (only when registration form is open) */}
        {acceptingRegistrations && (
          <aside className="hidden lg:block sticky top-24 space-y-4">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 space-y-3">
              <div className="text-[17px] font-semibold text-[#0F172A]">Application Sections</div>
              <nav className="space-y-1 text-[13px]">
                {[
                  ['01', 'Personal Information', '#sec-personal'],
                  ['02', 'Academic & Unit Mapping', '#sec-academic'],
                  ['03', 'Address Details', '#sec-address'],
                  ['04', 'Language Proficiency', '#sec-languages'],
                  ['05', 'NSS Experience & Roles', '#sec-experience'],
                  ['06', 'Declaration & Submit', '#sec-declaration']
                ].map(([num, label, href], idx) => (
                  <a
                    key={num}
                    href={href}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg font-medium transition-colors ${
                      idx === 0
                        ? 'bg-[#EEF2FF] text-[#0F1F5C]'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <span className="text-[13px] opacity-80">{num}</span>
                    <span>{label}</span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 space-y-3">
              <div className="text-[17px] font-semibold text-[#0F172A]">Already Registered?</div>
              <p className="text-[13px] font-medium text-[#475569] leading-relaxed">
                Check your selection status or download your registration slip anytime.
              </p>
              <Button asChild variant="secondary" size="sm" className="w-full">
                <Link to="/track-registration">
                  Track Application Status &rarr;
                </Link>
              </Button>
            </div>
          </aside>
        )}

        {/* Right Column: Modular Section Cards */}
        <div className="min-w-0 space-y-5">
          {/* Mobile Section Quick-Jump & Track Link (only when registration form is open) */}
          {acceptingRegistrations && (
            <div className="lg:hidden space-y-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {[
                  ['01 Personal', '#sec-personal'],
                  ['02 Academic', '#sec-academic'],
                  ['03 Address', '#sec-address'],
                  ['04 Languages', '#sec-languages'],
                  ['05 Experience', '#sec-experience'],
                  ['06 Submit', '#sec-declaration']
                ].map(([label, href], idx) => (
                  <a
                    key={label}
                    href={href}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-[13px] font-medium border transition-colors ${
                      idx === 0
                        ? 'bg-[#0F1F5C] text-white border-[#0F1F5C]'
                        : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {label}
                  </a>
                ))}
              </div>
              <Link
                to="/track-registration"
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] text-[14px] font-semibold text-[#0F1F5C]"
              >
                <span>Already registered? Track your application status</span>
                <span>&rarr;</span>
              </Link>
            </div>
          )}

          {generalError && (
            <div className="mb-6">
              <AlertBanner type="error">{generalError}</AlertBanner>
            </div>
          )}

          {errors.length > 0 && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
              <p className="font-semibold text-[15px] mb-2">Please fix the following validation errors:</p>
              <ul className="list-disc pl-5 text-[15px] space-y-1">
                {errors.map((err, idx) => (
                  <li key={`${err.param}-${idx}`}>{err.msg}</li>
                ))}
              </ul>
              {hasDuplicateError && (
                <div className="mt-3 pt-3 border-t border-red-200 text-[15px]">
                  Already registered?{' '}
                  <Link to="/track-registration" className="font-semibold underline text-red-800">
                    Check your status on the Track Registration Page
                  </Link>
                </div>
              )}
            </div>
          )}

          {!acceptingRegistrations ? (
            <div className="bg-white text-center py-12 px-6 rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <div className="w-12 h-12 mx-auto rounded-lg bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mb-4">
                <Lock className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <h2 className="text-[20px] font-semibold text-[#0F172A] mb-2">
                Volunteer Registrations Are Currently Closed
              </h2>
              <p className="text-[#475569] text-[15px] max-w-md mx-auto mb-6">
                The NSS Volunteer Registration Portal is currently not accepting new applications.
                For any queries, please contact your respective NSS Programme Officer.
              </p>
              <Button asChild variant="primary" size="md" className="gap-2">
                <Link to="/track-registration">
                  <Search className="w-4 h-4" strokeWidth={1.5} />
                  Track Existing Application
                </Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* SECTION 1: Personal Information */}
              <section id="sec-personal" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <div className="border-b border-[#E2E8F0] pb-3.5 mb-5 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                      <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">01</span>
                      <UserCheck className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                      Personal Information
                    </h2>
                    <p className="text-[13px] font-medium text-[#64748B] mt-1">
                      Enter your official student details matching your university and Aadhaar records.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FloatingInput
                    id="applicant_name"
                    name="applicant_name"
                    type="text"
                    label="Full Name (As per 10th Certificate)"
                    placeholder="Enter full name as per 10th certificate"
                    value={form.applicant_name}
                    onChange={handleFieldChange}
                    error={fieldErrors.applicant_name || ''}
                    required
                  />

                  <FloatingInput
                    id="univ_reg_no"
                    name="univ_reg_no"
                    type="text"
                    label="University Register / Application No."
                    placeholder="e.g. 25MCA00PY0085"
                    value={form.univ_reg_no}
                    onChange={handleFieldChange}
                    error={fieldErrors.univ_reg_no || ''}
                    inputClassName="uppercase"
                    required
                  />

                  <FloatingInput
                    id="email"
                    name="email"
                    type="email"
                    label="Email Address"
                    placeholder="student@pondiuni.ac.in"
                    value={form.email}
                    onChange={handleFieldChange}
                    error={fieldErrors.email || ''}
                    required
                  />

                  <FloatingInput
                    id="contact_number"
                    name="contact_number"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    label="Contact Mobile Number"
                    hint="WhatsApp enabled"
                    placeholder="10-digit mobile number"
                    value={form.contact_number}
                    onChange={handleFieldChange}
                    error={fieldErrors.contact_number || ''}
                    required
                  />

                  <FloatingInput
                    id="alt_contact_number"
                    name="alt_contact_number"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    label="Alternate Contact Number"
                    hint="Optional"
                    placeholder="10-digit alternate number"
                    value={form.alt_contact_number}
                    onChange={handleFieldChange}
                    error={fieldErrors.alt_contact_number || ''}
                  />

                  <ModernSelect
                    id="native_state"
                    name="native_state"
                    label="Native State / UT"
                    value={form.native_state}
                    onChange={handleFieldChange}
                    placeholder="Select native state / UT"
                    options={constants?.NATIVE_STATES || []}
                    searchable
                    required
                    error={fieldErrors.native_state || ''}
                  />
                </div>

                <div className="mt-5">
                  <FieldLabel htmlFor="gender" required>
                    Gender
                  </FieldLabel>
                  <ChoiceGroup
                    id="gender"
                    name="gender"
                    variant="cards"
                    layout="grid-2"
                    value={form.gender}
                    onChange={handleFieldChange}
                    options={[
                      { value: 'Male', label: 'Male', description: 'Male volunteer applicant' },
                      { value: 'Female', label: 'Female', description: 'Female volunteer applicant' },
                      { value: 'Transgender', label: 'Transgender', description: 'Transgender volunteer applicant' },
                      { value: 'Prefer not to say', label: 'Prefer not to say', description: 'Keep gender undisclosed' }
                    ]}
                    error={fieldErrors.gender || ''}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
                  <ModernDatePicker
                    id="dob"
                    name="dob"
                    label="Date of Birth"
                    value={form.dob}
                    onChange={handleFieldChange}
                    maxDate={new Date().toISOString().slice(0, 10)}
                    defaultViewYear={2004}
                    required
                    error={fieldErrors.dob || ''}
                  />

                  <FloatingInput
                    id="age"
                    name="age"
                    type="number"
                    min={15}
                    max={60}
                    label="Age"
                    hint="Auto-calculated"
                    placeholder="Age"
                    value={form.age}
                    onChange={handleFieldChange}
                    inputClassName="tabular-nums"
                    required
                    error={fieldErrors.age || ''}
                  />

                  <ModernSelect
                    id="blood_group"
                    name="blood_group"
                    label="Blood Group"
                    value={form.blood_group}
                    onChange={handleFieldChange}
                    placeholder="Select blood group"
                    options={constants?.BLOOD_GROUPS || []}
                    required
                    error={fieldErrors.blood_group || ''}
                  />
                </div>

                <div className="mt-4">
                  <FloatingInput
                    id="aadhaar_number"
                    name="aadhaar_number"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    autoComplete="off"
                    label="Aadhaar Number"
                    hint="12 digits"
                    placeholder="Enter 12-digit Aadhaar number"
                    value={form.aadhaar_number}
                    onChange={handleFieldChange}
                    inputClassName="tabular-nums"
                    required
                    error={fieldErrors.aadhaar_number || ''}
                  />
                </div>
              </section>

              {/* SECTION 2: Academic Information */}
              <section id="sec-academic" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <div className="border-b border-[#E2E8F0] pb-3.5 mb-5">
                  <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                    <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">02</span>
                    Academic Information &amp; Unit Assignment
                  </h2>
                  <p className="text-[13px] font-medium text-[#64748B] mt-1">
                    Selecting your department automatically maps your application to its Pondicherry University NSS Unit.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ModernSelect
                    id="department"
                    name="department"
                    label="Department / Centre / School"
                    value={form.department}
                    onChange={handleFieldChange}
                    placeholder="Search & select department"
                    groups={departmentGroups}
                    searchable
                    required
                    error={fieldErrors.department || ''}
                  />

                  <FloatingInput
                    id="unit_number_display"
                    type="text"
                    readOnly
                    label="Mapped NSS Unit Number"
                    hint="Auto-mapped"
                    value={form.unit_number}
                    placeholder="Auto-assigned from department"
                    inputClassName="font-semibold text-[#991B1B]"
                    required
                  />

                  <ModernSelect
                    id="course"
                    name="course"
                    label="Course / Programme"
                    value={form.course}
                    onChange={handleFieldChange}
                    placeholder="Select course / programme"
                    options={constants?.COURSES || []}
                    searchable
                    required
                    error={fieldErrors.course || ''}
                  />

                  <ModernSelect
                    id="year_of_study"
                    name="year_of_study"
                    label="Year of Study"
                    value={form.year_of_study}
                    onChange={handleFieldChange}
                    placeholder="Select year of study"
                    options={constants?.YEAR_OF_STUDY || []}
                    required
                    error={fieldErrors.year_of_study || ''}
                  />
                </div>
              </section>

              {/* SECTION 3: Address Information */}
              <section id="sec-address" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <div className="border-b border-[#E2E8F0] pb-3.5 mb-5">
                  <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                    <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">03</span>
                    Address Information
                  </h2>
                  <p className="text-[13px] font-medium text-[#64748B] mt-1">
                    Provide your current campus or Puducherry residence along with your native permanent address.
                  </p>
                </div>

                <div className="space-y-4">
                  <ModernTextarea
                    id="present_address"
                    name="present_address"
                    label="Present Address"
                    hint="Puducherry / Campus Hostel"
                    rows={2}
                    value={form.present_address}
                    onChange={handleFieldChange}
                    placeholder="Street, Room/Hostel No., City, Pincode"
                    error={fieldErrors.present_address || ''}
                    required
                  />

                  <ModernCheckbox
                    id="is_same_address"
                    name="is_same_address"
                    variant="switch"
                    checked={form.is_same_address}
                    onChange={handleFieldChange}
                    label="Permanent Address is same as Present Address"
                  />

                  <ModernTextarea
                    id="permanent_address"
                    name="permanent_address"
                    label="Permanent Address"
                    rows={2}
                    readOnly={form.is_same_address}
                    value={form.permanent_address}
                    onChange={handleFieldChange}
                    placeholder="Native/Home Address, Pincode"
                    error={fieldErrors.permanent_address || ''}
                    required
                  />
                </div>
              </section>

              {/* SECTION 4: Language Proficiency */}
              <section id="sec-languages" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <div className="border-b border-[#E2E8F0] pb-3.5 mb-5">
                  <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                    <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">04</span>
                    Language Proficiency
                  </h2>
                </div>
                <FieldLabel required hint={`${form.languages_spoken.length} selected`}>
                  Languages Spoken &amp; Written
                </FieldLabel>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {constants?.INDIAN_LANGUAGES?.map((lang) => {
                    const checked = form.languages_spoken.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleArrayItem('languages_spoken', lang)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-[14px] font-semibold cursor-pointer transition-colors text-left ${
                          checked
                            ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#CBD5E1]'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                            checked ? 'bg-[#991B1B] border-[#991B1B] text-white' : 'bg-white border-[#CBD5E1]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                        </span>
                        <span>{lang}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* SECTION 5: NSS Experience, Media Roles & Leadership */}
              <section id="sec-experience" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5">
                <div className="border-b border-[#E2E8F0] pb-3.5">
                  <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                    <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">05</span>
                    NSS History, Media Roles &amp; Leadership Interest
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  <div>
                    <FieldLabel htmlFor="is_previous_volunteer" required>
                      Have you been an NSS Volunteer previously?
                    </FieldLabel>
                    <ChoiceGroup
                      id="is_previous_volunteer"
                      name="is_previous_volunteer"
                      variant="segmented"
                      layout="grid-2"
                      value={form.is_previous_volunteer}
                      onChange={handleFieldChange}
                      options={['No', 'Yes']}
                    />
                  </div>

                  {form.is_previous_volunteer === 'Yes' && (
                    <FileDropzone
                      id="certificate"
                      accept=".pdf,.jpg,.jpeg,.png"
                      file={certificateFile}
                      onChange={handleFileChange}
                      error={fileError || fieldErrors.certificate || ''}
                      title="NSS Certificate / ID Card *"
                      subtitle="PDF, JPG, PNG · Max 150 KB"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="interested_in_media" required>
                      Interested in Media / PR / Documentation Team?
                    </FieldLabel>
                    <ChoiceGroup
                      id="interested_in_media"
                      name="interested_in_media"
                      variant="segmented"
                      layout="grid-2"
                      value={form.interested_in_media}
                      onChange={handleFieldChange}
                      options={['No', 'Yes']}
                    />
                  </div>

                  <div>
                    <FieldLabel htmlFor="interested_in_leadership" required>
                      Interested in being a leader in NSS PU?
                    </FieldLabel>
                    <ChoiceGroup
                      id="interested_in_leadership"
                      name="interested_in_leadership"
                      variant="segmented"
                      layout="grid-2"
                      value={form.interested_in_leadership}
                      onChange={handleFieldChange}
                      options={['No', 'Yes']}
                      error={fieldErrors.interested_in_leadership || ''}
                    />
                  </div>
                </div>

                {form.interested_in_media === 'Yes' && (
                  <div>
                    <FieldLabel hint="Select all that apply">
                      Preferred Media / Creative Roles
                    </FieldLabel>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {constants?.MEDIA_ROLES?.map((role) => {
                        const checked = form.media_roles.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            onClick={() => toggleArrayItem('media_roles', role)}
                            className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-[14px] font-semibold cursor-pointer transition-colors text-left ${
                              checked
                                ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-white hover:border-[#CBD5E1]'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                                checked ? 'bg-[#991B1B] border-[#991B1B] text-white' : 'bg-white border-[#CBD5E1]'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                            </span>
                            <span>{role}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <ModernTextarea
                  id="extra_curricular_skills"
                  name="extra_curricular_skills"
                  label="Extra Curricular Skills"
                  hint="Optional"
                  rows={2}
                  value={form.extra_curricular_skills}
                  onChange={handleFieldChange}
                  placeholder="e.g. Sports, Music, Dance, Public Speaking, Fine Arts, First Aid, Event Management"
                  error={fieldErrors.extra_curricular_skills || ''}
                />
              </section>

              {/* SECTION 6: Declaration */}
              <section id="sec-declaration" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5">
                <div className="border-b border-[#E2E8F0] pb-3.5">
                  <h2 className="text-[20px] font-semibold text-[#172033] flex items-center gap-2.5">
                    <span className="text-[13px] font-medium px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#991B1B]">06</span>
                    Declaration &amp; Submit
                  </h2>
                </div>
                <div className="rounded-xl bg-[#FEF2F2]/70 border border-[#991B1B]/25 p-4">
                  <div className="flex items-start gap-3">
                    <ModernCheckbox
                      id="declaration_accepted"
                      name="declaration_accepted"
                      checked={form.declaration_accepted}
                      onChange={handleFieldChange}
                      ariaLabel="Accept student declaration"
                      className="mt-0.5 shrink-0"
                    />
                    <span
                      onClick={() =>
                        handleFieldChange({
                          target: {
                            name: 'declaration_accepted',
                            checked: !form.declaration_accepted,
                            type: 'checkbox'
                          }
                        })
                      }
                      className="text-[15px] text-[#334155] leading-relaxed cursor-pointer select-none"
                    >
                      <strong className="font-semibold text-[#172033]">Student Declaration:</strong> I hereby declare
                      that all the information provided in this volunteer application form is authentic,
                      accurate, and complete. If selected, I agree to abide by the rules, discipline, and
                      community service code of the National Service Scheme (NSS), Pondicherry University.
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={submitting}
                  className="w-full gap-2"
                >
                  {!submitting && <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />}
                  {submitting ? 'Submitting Application...' : 'Submit NSS Volunteer Application'}
                </Button>
              </section>
            </form>
          )}
        </div>
      </div>
      )}

      <ConfirmationModal
        open={confirmSubmitOpen}
        onClose={() => setConfirmSubmitOpen(false)}
        onConfirm={performSubmit}
        loading={submitting}
        variant="primary"
        title="Confirm NSS Application Submission"
        description="Please review your key enrollment details before submitting your volunteer application."
        confirmLabel="Confirm & Submit Application"
        details={
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[13px] font-medium">
            <div>
              <span className="text-[#64748B]">Applicant:</span>{' '}
              <span className="text-[#172033]">{form.applicant_name || '-'}</span>
            </div>
            <div>
              <span className="text-[#64748B]">Univ Reg No:</span>{' '}
              <span className="text-[#172033]">
                {form.univ_reg_no ? form.univ_reg_no.toUpperCase() : '-'}
              </span>
            </div>
            <div>
              <span className="text-[#64748B]">Department:</span>{' '}
              <span className="text-[#172033]">{form.department || '-'}</span>
            </div>
            <div>
              <span className="text-[#64748B]">Assigned Unit:</span>{' '}
              <span className="text-[#991B1B]">{form.unit_number || 'Pending'}</span>
            </div>
          </div>
        }
      />
    </div>
  );
}
