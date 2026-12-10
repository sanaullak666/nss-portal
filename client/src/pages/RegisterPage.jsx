import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, Search, Upload, UserCheck } from 'lucide-react';
import api from '../api/client';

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
  const [constants, setConstants] = useState(null);
  const [acceptingRegistrations, setAcceptingRegistrations] = useState(true);
  const [loadingConstants, setLoadingConstants] = useState(true);
  const [form, setForm] = useState(INITIAL_FORM);
  const [certificateFile, setCertificateFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState([]);
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/constants')
      .then((res) => {
        if (!active) return;
        setConstants(res.data.constants);
        setAcceptingRegistrations(Boolean(res.data.acceptingRegistrations));
      })
      .catch(() => {
        if (!active) return;
        setGeneralError('Unable to load registration form configuration. Please refresh the page.');
      })
      .finally(() => {
        if (active) setLoadingConstants(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);
    setGeneralError('');

    if (form.is_previous_volunteer === 'Yes' && !certificateFile) {
      const msg = 'Certificate upload is required for previous NSS volunteers.';
      setErrors([{ param: 'certificate', msg }]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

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

      const res = await api.post('/register', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success && res.data?.registrationId) {
        navigate(`/success/${res.data.registrationId}`, {
          state: { registration: res.data.registration }
        });
      }
    } catch (err) {
      const data = err.response?.data;
      if (data?.acceptingRegistrations === false) {
        setAcceptingRegistrations(false);
      }
      if (Array.isArray(data?.errors) && data.errors.length > 0) {
        setErrors(data.errors);
      } else {
        setGeneralError(data?.error || 'An error occurred while submitting your registration.');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingConstants) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <div className="inline-block w-10 h-10 border-4 border-[#0F1F5C] border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-slate-600 font-medium">Loading PU NSS Registration Portal...</p>
      </div>
    );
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
      {/* Split Institutional Hero Banner */}
      <div className="rounded-2xl bg-[#091442] text-white p-6 sm:p-8 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3.5 max-w-2xl">
            <div className="inline-flex items-center gap-2.5 bg-white px-2.5 py-1.5 rounded-xl">
              <img
                src="/images/pondilogo.png"
                alt="Pondicherry University Logo"
                className="h-8 w-auto object-contain"
              />
              <img
                src="/images/40yearslogo.jpg"
                alt="40 Years Celebration Logo"
                className="h-8 w-auto object-contain rounded"
              />
              <img
                src="/images/nsslogo.jpg"
                alt="NSS Logo"
                className="h-8 w-8 object-contain rounded-full"
              />
            </div>

            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-white/10 border border-white/15 text-slate-100 text-[11px] font-semibold tracking-wide uppercase">
                National Service Scheme &middot; Pondicherry University Wing
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              NSS Volunteer Registration {new Date().getFullYear()}
            </h1>

            <p className="text-slate-300 text-sm leading-relaxed">
              Not Me, But You &mdash; Apply to join Pondicherry University&apos;s campus community
              service wing. Your department automatically maps to its assigned NSS Unit.
            </p>
          </div>

          <div className="w-full lg:w-[340px] shrink-0 rounded-xl bg-white/[0.08] border border-white/15 p-5 space-y-3">
            <div className="text-sm font-semibold text-white">Enrollment Highlights</div>
            <div className="space-y-2.5 text-xs sm:text-sm text-slate-200">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/15 text-white shrink-0">01</span>
                <span>Automatic Unit assignment by Department</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/15 text-white shrink-0">02</span>
                <span>Instant printable PDF Registration Slip</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/15 text-white shrink-0">03</span>
                <span>Track selection &amp; portal access anytime</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className={acceptingRegistrations ? 'grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-7 items-start' : 'max-w-3xl mx-auto'}>
        {/* Left Sidebar: Section Guide & Track Card (only when registration form is open) */}
        {acceptingRegistrations && (
          <aside className="hidden lg:block sticky top-24 space-y-4">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 space-y-3">
              <div className="text-sm font-semibold text-[#0F172A]">Application Sections</div>
              <nav className="space-y-1 text-xs">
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
                    <span className="font-mono text-[11px] opacity-80">{num}</span>
                    <span>{label}</span>
                  </a>
                ))}
              </nav>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 space-y-3">
              <div className="text-sm font-semibold text-[#0F172A]">Already Registered?</div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Check your selection status or download your registration slip anytime.
              </p>
              <Link
                to="/track-registration"
                className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-semibold text-[#0F1F5C] hover:bg-[#EEF2FF] transition-colors"
              >
                Track Application Status &rarr;
              </Link>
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
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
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
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] text-xs font-semibold text-[#0F1F5C]"
              >
                <span>Already registered? Track your application status</span>
                <span>&rarr;</span>
              </Link>
            </div>
          )}

          {generalError && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" strokeWidth={1.5} />
              <div className="text-sm font-medium">{generalError}</div>
            </div>
          )}

          {errors.length > 0 && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
              <p className="font-semibold text-sm mb-2">Please fix the following validation errors:</p>
              <ul className="list-disc pl-5 text-sm space-y-1">
                {errors.map((err, idx) => (
                  <li key={`${err.param}-${idx}`}>{err.msg}</li>
                ))}
              </ul>
              {hasDuplicateError && (
                <div className="mt-3 pt-3 border-t border-red-200 text-xs sm:text-sm">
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
              <h2 className="text-xl font-semibold text-[#0F172A] mb-2">
                Volunteer Registrations Are Currently Closed
              </h2>
              <p className="text-[#475569] text-sm max-w-md mx-auto mb-6">
                The NSS Volunteer Registration Portal is currently not accepting new applications.
                For any queries, please contact your respective NSS Programme Officer.
              </p>
              <Link
                to="/track-registration"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1F5C] text-white text-sm font-medium hover:bg-[#172E7C] transition-colors duration-150"
              >
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Track Existing Application
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* SECTION 1: Personal Information */}
              <section id="sec-personal" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 mb-5 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">01</span>
                  <UserCheck className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                  Personal Information
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="applicant_name">
                      Full Name (As given in 10th certificate) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="applicant_name"
                      name="applicant_name"
                      type="text"
                      value={form.applicant_name}
                      onChange={handleFieldChange}
                      placeholder="Enter full name as per 10th certificate"
                      className={inputClass('applicant_name')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="univ_reg_no">
                      University Register / Application No. <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="univ_reg_no"
                      name="univ_reg_no"
                      type="text"
                      value={form.univ_reg_no}
                      onChange={handleFieldChange}
                      placeholder="e.g. 25MCA00PY0085"
                      className={`${inputClass('univ_reg_no')} uppercase`}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="email">
                      Email Address <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={handleFieldChange}
                      placeholder="student@pondiuni.ac.in"
                      className={inputClass('email')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="contact_number">
                      Contact Mobile Number (WhatsApp Enabled) <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="contact_number"
                      name="contact_number"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={form.contact_number}
                      onChange={handleFieldChange}
                      placeholder="10-digit mobile number"
                      className={inputClass('contact_number')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="alt_contact_number">
                      Alternate Contact Number
                    </label>
                    <input
                      id="alt_contact_number"
                      name="alt_contact_number"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={form.alt_contact_number}
                      onChange={handleFieldChange}
                      placeholder="10-digit mobile number (Optional)"
                      className={inputClass('alt_contact_number')}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="gender">
                      Gender <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="gender"
                      name="gender"
                      value={form.gender}
                      onChange={handleFieldChange}
                      className={inputClass('gender')}
                      required
                    >
                      <option value="">-- Select Gender --</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Transgender">Transgender</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="dob">
                      Date of Birth <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="dob"
                      name="dob"
                      type="date"
                      value={form.dob}
                      onChange={handleFieldChange}
                      className={inputClass('dob')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="age">
                      Age <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="age"
                      name="age"
                      type="number"
                      min={15}
                      max={60}
                      value={form.age}
                      onChange={handleFieldChange}
                      placeholder="Age"
                      className={inputClass('age')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="blood_group">
                      Blood Group <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="blood_group"
                      name="blood_group"
                      value={form.blood_group}
                      onChange={handleFieldChange}
                      className={inputClass('blood_group')}
                      required
                    >
                      <option value="">-- Select --</option>
                      {constants?.BLOOD_GROUPS?.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="aadhaar_number">
                      Aadhaar Number <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="aadhaar_number"
                      name="aadhaar_number"
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      autoComplete="off"
                      value={form.aadhaar_number}
                      onChange={handleFieldChange}
                      placeholder="12-digit Aadhaar Number"
                      className={inputClass('aadhaar_number')}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="native_state">
                      Native State / UT <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="native_state"
                      name="native_state"
                      value={form.native_state}
                      onChange={handleFieldChange}
                      className={inputClass('native_state')}
                      required
                    >
                      <option value="">-- Select Native State / UT --</option>
                      {constants?.NATIVE_STATES?.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* SECTION 2: Academic Information */}
              <section id="sec-academic" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 mb-5 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">02</span>
                  Academic Information &amp; Unit Assignment
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="department">
                      Department / Centre / School <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="department"
                      name="department"
                      value={form.department}
                      onChange={handleFieldChange}
                      className={inputClass('department')}
                      required
                    >
                      <option value="">-- Select Department --</option>
                      {departmentGroups.map(([unitKey, depts]) => (
                        <optgroup key={unitKey} label={unitKey}>
                          {depts.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="unit_number_display">
                      Mapped NSS Unit Number <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="unit_number_display"
                      type="text"
                      readOnly
                      value={form.unit_number}
                      placeholder="Auto-mapped NSS Unit when department is selected"
                      className="w-full rounded-lg border border-[#0F1F5C]/30 bg-[#EEF2FF] px-3.5 py-2.5 text-sm font-mono font-semibold text-[#0F1F5C] cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="course">
                      Course / Programme <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="course"
                      name="course"
                      value={form.course}
                      onChange={handleFieldChange}
                      className={inputClass('course')}
                      required
                    >
                      <option value="">-- Select Course --</option>
                      {constants?.COURSES?.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="year_of_study">
                      Year of Study <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="year_of_study"
                      name="year_of_study"
                      value={form.year_of_study}
                      onChange={handleFieldChange}
                      className={inputClass('year_of_study')}
                      required
                    >
                      <option value="">-- Select Year --</option>
                      {constants?.YEAR_OF_STUDY?.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* SECTION 3: Address Information */}
              <section id="sec-address" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 mb-5 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">03</span>
                  Address Information
                </h2>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="present_address">
                      Present Address (Puducherry / Campus Hostel) <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="present_address"
                      name="present_address"
                      rows={2}
                      value={form.present_address}
                      onChange={handleFieldChange}
                      placeholder="Street, Room/Hostel No., City, Pincode"
                      className={inputClass('present_address')}
                      required
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      name="is_same_address"
                      checked={form.is_same_address}
                      onChange={handleFieldChange}
                      className="rounded border-slate-300 text-[#0F1F5C] focus:ring-[#0F1F5C]"
                    />
                    Permanent Address is same as Present Address
                  </label>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="permanent_address">
                      Permanent Address <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="permanent_address"
                      name="permanent_address"
                      rows={2}
                      readOnly={form.is_same_address}
                      value={form.permanent_address}
                      onChange={handleFieldChange}
                      placeholder="Native/Home Address, Pincode"
                      className={`${inputClass('permanent_address')} ${
                        form.is_same_address ? 'bg-slate-100 cursor-not-allowed' : ''
                      }`}
                      required
                    />
                  </div>
                </div>
              </section>

              {/* SECTION 4: Language Proficiency */}
              <section id="sec-languages" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 mb-5 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">04</span>
                  Language Proficiency
                </h2>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Select Languages Spoken &amp; Written <span className="text-red-600">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {constants?.INDIAN_LANGUAGES?.map((lang) => (
                    <label
                      key={lang}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs sm:text-sm cursor-pointer transition ${
                        form.languages_spoken.includes(lang)
                          ? 'bg-[#EEF2FF] border-[#0F1F5C] text-[#0F1F5C] font-semibold'
                          : 'bg-white border-[#CBD5E1] text-slate-700 hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form.languages_spoken.includes(lang)}
                        onChange={() => toggleArrayItem('languages_spoken', lang)}
                        className="rounded border-slate-300 text-[#0F1F5C]"
                      />
                      <span>{lang}</span>
                    </label>
                  ))}
                </div>
              </section>

              {/* SECTION 5: NSS Experience, Media Roles & Leadership */}
              <section id="sec-experience" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 mb-5 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">05</span>
                  NSS History, Media Roles &amp; Leadership Interest
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="is_previous_volunteer">
                      Have you been an NSS Volunteer previously? <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="is_previous_volunteer"
                      name="is_previous_volunteer"
                      value={form.is_previous_volunteer}
                      onChange={handleFieldChange}
                      className={inputClass('is_previous_volunteer')}
                      required
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>

                  {form.is_previous_volunteer === 'Yes' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="certificate">
                        Upload NSS Certificate / ID Card (PDF, JPG, PNG - Max 150 KB){' '}
                        <span className="text-red-600">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-dashed border-[#0F1F5C]/50 bg-blue-50/40 text-xs sm:text-sm text-[#0F1F5C] font-medium cursor-pointer hover:bg-blue-50">
                          <Upload className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            {certificateFile ? certificateFile.name : 'Choose file (PDF, JPG, PNG · max 150 KB)'}
                          </span>
                          <input
                            id="certificate"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {fileError && <p className="text-xs text-red-600 font-semibold mt-1">{fileError}</p>}
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="interested_in_media">
                    Interested in Media / PR / Documentation Team? <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="interested_in_media"
                    name="interested_in_media"
                    value={form.interested_in_media}
                    onChange={handleFieldChange}
                    className={inputClass('interested_in_media')}
                    required
                  >
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>

                {form.interested_in_media === 'Yes' && (
                  <div className="mt-4">
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      Select Preferred Media / Creative Roles:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {constants?.MEDIA_ROLES?.map((role) => (
                        <label
                          key={role}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs sm:text-sm cursor-pointer transition ${
                            form.media_roles.includes(role)
                              ? 'bg-amber-50 border-amber-500 text-amber-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={form.media_roles.includes(role)}
                            onChange={() => toggleArrayItem('media_roles', role)}
                            className="rounded border-slate-300 text-amber-600"
                          />
                          <span>{role}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="extra_curricular_skills">
                    Extra Curricular Skills (Mention if any)
                  </label>
                  <textarea
                    id="extra_curricular_skills"
                    name="extra_curricular_skills"
                    rows={2}
                    value={form.extra_curricular_skills}
                    onChange={handleFieldChange}
                    placeholder="e.g. Sports, Music, Dance, Public Speaking, Fine Arts, First Aid, Event Management"
                    className={inputClass('extra_curricular_skills')}
                  />
                </div>

                <div className="mt-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="interested_in_leadership">
                    Are you interested in being a leader in NSS PU? <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="interested_in_leadership"
                    name="interested_in_leadership"
                    value={form.interested_in_leadership}
                    onChange={handleFieldChange}
                    className={inputClass('interested_in_leadership')}
                    required
                  >
                    <option value="">-- Select Option --</option>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
                </div>
              </section>

              {/* SECTION 6: Declaration */}
              <section id="sec-declaration" className="scroll-mt-24 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5">
                <h2 className="text-base font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-3 flex items-center gap-2.5">
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">06</span>
                  Declaration &amp; Submit
                </h2>
                <div className="rounded-xl bg-[#FEF2F2] border border-[#C81E2B]/30 p-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      name="declaration_accepted"
                      checked={form.declaration_accepted}
                      onChange={handleFieldChange}
                      className="mt-1 rounded border-slate-300 text-[#C81E2B] focus:ring-[#C81E2B]"
                      required
                    />
                    <span className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      <strong className="text-slate-900">Student Declaration:</strong> I hereby declare
                      that all the information provided in this volunteer application form is authentic,
                      accurate, and complete. If selected, I agree to abide by the rules, discipline, and
                      community service code of the National Service Scheme (NSS), Pondicherry University.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white font-semibold text-sm transition-colors duration-150 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                  {submitting ? 'Submitting Application...' : 'Submit NSS Volunteer Application'}
                </button>
              </section>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
