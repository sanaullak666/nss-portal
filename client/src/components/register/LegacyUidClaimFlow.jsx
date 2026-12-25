import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  MailCheck,
  Search,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import AlertBanner from '../ui/AlertBanner';
import ChoiceGroup from '../ui/ChoiceGroup';
import FieldLabel from '../ui/FieldLabel';
import FloatingInput from '../ui/FloatingInput';
import ModernCheckbox from '../ui/ModernCheckbox';
import ModernDatePicker from '../ui/ModernDatePicker';
import ModernSelect from '../ui/ModernSelect';
import ModernTextarea from '../ui/ModernTextarea';
import { Button } from '@/components/ui/button';

const INITIAL_LEGACY_DETAILS = {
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
  course: '',
  year_of_study: '',
  present_address: '',
  permanent_address: '',
  is_same_address: false,
  languages_spoken: [],
  is_previous_volunteer: 'Yes',
  interested_in_media: 'No',
  media_roles: [],
  extra_curricular_skills: '',
  interested_in_leadership: 'No',
  declaration_accepted: false
};

function calculateAgeFromDob(dobStr) {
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
}

const STEP_LABELS = ['Lookup UID', 'Confirm Identity', 'Complete Details', 'Verify Email', 'Submitted'];

export default function LegacyUidClaimFlow({ constants, initialUid = '', onBack }) {
  const [step, setStep] = useState(1);
  const [uidInput, setUidInput] = useState(String(initialUid || '').toUpperCase());
  const [legacyRecord, setLegacyRecord] = useState(null);
  const [legacyAttendance, setLegacyAttendance] = useState(null);
  const [form, setForm] = useState(INITIAL_LEGACY_DETAILS);
  const [errors, setErrors] = useState([]);
  const [generalError, setGeneralError] = useState('');
  const [alreadyClaimed, setAlreadyClaimed] = useState(false);

  const [lookupBusy, setLookupBusy] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingAndClaiming, setVerifyingAndClaiming] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [claimedResult, setClaimedResult] = useState(null);

  const fieldErrors = {};
  errors.forEach((e) => {
    if (e?.param && !fieldErrors[e.param]) fieldErrors[e.param] = e.msg;
  });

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
      const processed = name === 'univ_reg_no' ? value.toUpperCase() : value;
      next[name] = processed;
      if (name === 'present_address' && prev.is_same_address) {
        next.permanent_address = processed;
      }
      if (name === 'dob') {
        next.age = calculateAgeFromDob(processed);
      }
      if (name === 'interested_in_media' && processed !== 'Yes') {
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

  const handleLookup = async (e) => {
    e.preventDefault();
    setGeneralError('');
    setAlreadyClaimed(false);
    const cleanUid = uidInput.trim().toUpperCase();
    if (!cleanUid) {
      setGeneralError('Please enter your PU NSS UID (e.g., PUNSS-U1066).');
      return;
    }

    setLookupBusy(true);
    try {
      const res = await api.post('/legacy/lookup', { uid: cleanUid });
      if (res.data?.success && res.data?.volunteer) {
        setLegacyRecord(res.data.volunteer);
        setLegacyAttendance(res.data.attendance || null);
        setStep(2);
      }
    } catch (err) {
      const data = err.response?.data;
      setAlreadyClaimed(Boolean(data?.claimed));
      setGeneralError(data?.error || 'Could not look up PU NSS UID.');
    } finally {
      setLookupBusy(false);
    }
  };

  const validateDetailsBeforeOtp = () => {
    const issues = [];
    if (!form.univ_reg_no.trim()) issues.push({ param: 'univ_reg_no', msg: 'University Register Number is required.' });
    if (!form.course) issues.push({ param: 'course', msg: 'Course is required.' });
    if (!form.year_of_study) issues.push({ param: 'year_of_study', msg: 'Year of Study is required.' });
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      issues.push({ param: 'email', msg: 'Please provide a valid email address.' });
    }
    if (!/^[6-9]\d{9}$/.test(form.contact_number.trim())) {
      issues.push({ param: 'contact_number', msg: 'Contact number must be a valid 10-digit Indian mobile number.' });
    }
    if (form.alt_contact_number.trim() && !/^[6-9]\d{9}$/.test(form.alt_contact_number.trim())) {
      issues.push({ param: 'alt_contact_number', msg: 'Alternate number must be 10 digits starting with 6-9.' });
    }
    if (!form.native_state) issues.push({ param: 'native_state', msg: 'Native State is required.' });
    if (!form.gender) issues.push({ param: 'gender', msg: 'Gender is required.' });
    if (!form.dob) issues.push({ param: 'dob', msg: 'Date of Birth is required.' });
    const ageNum = parseInt(form.age, 10);
    if (Number.isNaN(ageNum) || ageNum < 15 || ageNum > 60) {
      issues.push({ param: 'age', msg: 'Valid age (15-60) is required.' });
    }
    if (!form.blood_group) issues.push({ param: 'blood_group', msg: 'Blood Group is required.' });
    if (!/^\d{12}$/.test(form.aadhaar_number.trim())) {
      issues.push({ param: 'aadhaar_number', msg: 'Aadhaar Number must be exactly 12 digits.' });
    }
    if (!form.present_address.trim()) issues.push({ param: 'present_address', msg: 'Present Address is required.' });
    if (!form.permanent_address.trim()) issues.push({ param: 'permanent_address', msg: 'Permanent Address is required.' });
    if (!form.languages_spoken || form.languages_spoken.length === 0) {
      issues.push({ param: 'languages_spoken', msg: 'Select at least one language.' });
    }
    if (form.interested_in_media === 'Yes' && (!form.media_roles || form.media_roles.length === 0)) {
      issues.push({ param: 'media_roles', msg: 'Select at least one Media Role or choose No.' });
    }
    if (!form.declaration_accepted) {
      issues.push({ param: 'declaration_accepted', msg: 'You must accept the student declaration.' });
    }
    return issues;
  };

  const sendOtpRequest = async () => {
    setGeneralError('');
    setSendingOtp(true);
    try {
      const res = await api.post('/legacy/send-otp', {
        uid: legacyRecord.uid,
        email: form.email.trim().toLowerCase()
      });
      if (res.data?.success) {
        setOtpChallengeToken(res.data.otpChallengeToken || '');
        setOtpInput('');
        setStep(4);
        notify.success(res.data.message || 'Verification OTP sent to your email.');
      }
    } catch (err) {
      setGeneralError(err.response?.data?.error || 'Failed to send verification OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleContinueToOtp = async (e) => {
    e.preventDefault();
    setErrors([]);
    setGeneralError('');
    const issues = validateDetailsBeforeOtp();
    if (issues.length > 0) {
      setErrors(issues);
      notify.error(issues[0].msg);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    await sendOtpRequest();
  };

  const handleVerifyAndClaim = async (e) => {
    e.preventDefault();
    setErrors([]);
    setGeneralError('');
    const cleanOtp = otpInput.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setGeneralError('Enter the 6-digit OTP sent to your email.');
      return;
    }

    setVerifyingAndClaiming(true);
    try {
      const verifyRes = await api.post('/legacy/verify-otp', {
        uid: legacyRecord.uid,
        email: form.email.trim().toLowerCase(),
        otp: cleanOtp,
        otpChallengeToken
      });

      const claimVerificationToken = verifyRes.data?.claimVerificationToken || '';
      const claimRes = await api.post('/legacy/claim', {
        uid: legacyRecord.uid,
        claimVerificationToken,
        univ_reg_no: form.univ_reg_no.trim().toUpperCase(),
        course: form.course,
        year_of_study: form.year_of_study,
        email: form.email.trim().toLowerCase(),
        contact_number: form.contact_number.trim(),
        alt_contact_number: form.alt_contact_number.trim() || '',
        native_state: form.native_state,
        gender: form.gender,
        dob: form.dob,
        age: form.age,
        blood_group: form.blood_group,
        aadhaar_number: form.aadhaar_number.trim(),
        present_address: form.present_address.trim(),
        permanent_address: form.permanent_address.trim(),
        is_same_address: form.is_same_address ? '1' : '0',
        languages_spoken: form.languages_spoken,
        is_previous_volunteer: form.is_previous_volunteer,
        interested_in_media: form.interested_in_media,
        media_roles: form.interested_in_media === 'Yes' ? form.media_roles : [],
        extra_curricular_skills: form.extra_curricular_skills.trim(),
        interested_in_leadership: form.interested_in_leadership,
        declaration_accepted: form.declaration_accepted ? '1' : ''
      });

      if (claimRes.data?.success) {
        setClaimedResult(claimRes.data);
        setStep(5);
        notify.success('PU NSS UID verified and activated!');
      }
    } catch (err) {
      const data = err.response?.data;
      if (Array.isArray(data?.errors) && data.errors.length > 0) {
        setErrors(data.errors);
        setStep(3);
      }
      setGeneralError(data?.error || 'Could not verify OTP and claim UID.');
    } finally {
      setVerifyingAndClaiming(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Progress Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-[20px] font-semibold text-[#172033]">
                2026–2028 Volunteer UID Activation
              </h2>
              <p className="text-[13px] font-medium text-[#64748B]">
                Verify your existing PU NSS UID to activate your portal login with historical attendance preserved.
              </p>
            </div>
          </div>
          {onBack && step < 5 && (
            <Button type="button" variant="secondary" size="sm" onClick={onBack} className="gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" /> New Volunteer Form
            </Button>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2 pt-2 border-t border-[#F1F5F9]">
          {STEP_LABELS.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            const done = step > num;
            return (
              <div
                key={label}
                className={`rounded-xl px-2 py-2 text-center border transition-colors ${
                  active
                    ? 'bg-[#FEF2F2] border-[#991B1B]/40 text-[#991B1B]'
                    : done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                }`}
              >
                <div className="text-[12px] font-medium leading-tight">Step {num}</div>
                <div className="text-[12px] font-semibold truncate mt-0.5 hidden sm:block">{label}</div>
              </div>
            );
          })}
        </div>
      </div>

      {generalError && <AlertBanner type="error">{generalError}</AlertBanner>}

      {alreadyClaimed && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] font-medium text-amber-900">
            Already activated your UID? Sign in or use Forgot Password to recover access.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/login">Sign In</Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link to="/forgot-password">Forgot Password</Link>
            </Button>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
          <p className="font-semibold text-[15px] mb-2">Please fix the following validation errors:</p>
          <ul className="list-disc pl-5 text-[15px] space-y-1">
            {errors.map((err, idx) => (
              <li key={`${err.param}-${idx}`}>{err.msg}</li>
            ))}
          </ul>
        </div>
      )}

      {/* STEP 1: Enter UID */}
      {step === 1 && (
        <form
          onSubmit={handleLookup}
          className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5"
        >
          <div>
            <h3 className="text-[17px] font-semibold text-[#172033]">Enter Your Existing PU NSS UID</h3>
            <p className="text-[14px] text-[#64748B] mt-1">
              Works anytime — even when general registrations are closed. Example:{' '}
              <span className="font-mono text-[#991B1B]">PUNSS-U1066</span>
            </p>
          </div>

          <FloatingInput
            id="legacy_uid_input"
            name="uid"
            type="text"
            label="PU NSS UID"
            placeholder="e.g. PUNSS-U1066"
            value={uidInput}
            onChange={(e) => setUidInput(e.target.value.toUpperCase())}
            inputClassName="font-mono uppercase tracking-wide"
            required
          />

          <Button type="submit" variant="primary" size="md" loading={lookupBusy} className="gap-2">
            Find My UID Record <ArrowRight className="w-4 h-4" />
          </Button>
        </form>
      )}

      {/* STEP 2: Read-Only Confirmation */}
      {step === 2 && legacyRecord && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[17px] font-semibold text-[#172033]">Record Found — Confirm Your Identity</h3>
              <p className="text-[13px] font-medium text-[#64748B] mt-0.5">
                These details are locked to your 2026–2028 PU NSS batch roster. Contact Admin if there is an error.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">PU NSS UID</div>
              <div className="font-mono text-[16px] font-semibold text-[#991B1B] mt-0.5">
                {legacyRecord.uid}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">Assigned NSS Unit</div>
              <div className="text-[15px] font-semibold text-[#172033] mt-0.5">
                {legacyRecord.unit_number}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">Full Name</div>
              <div className="text-[15px] font-semibold text-[#172033] mt-0.5">
                {legacyRecord.name}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[#64748B]">Department</div>
              <div className="text-[15px] font-normal text-[#172033] mt-0.5">
                {legacyRecord.department}
              </div>
            </div>
          </div>

          {legacyAttendance && (
            <div className="rounded-xl bg-[#FEF2F2]/60 border border-[#FECACA] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold text-[#172033]">
                    Carried-Over Attendance (24.09.2026 – 18.12.2026)
                  </div>
                  <p className="text-[12px] font-medium text-[#64748B]">
                    Calculated as TAP (TNMPVA + TNSPVA) ÷ Conducted × 100
                    {legacyAttendance.bonus_pct > 0 ? ` + ${legacyAttendance.bonus_pct}% Late Bonus` : ''}
                  </p>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#991B1B] text-white text-[14px] font-semibold tabular-nums">
                  {legacyAttendance.percentage}%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                  <div className="text-[12px] font-medium text-[#64748B]">Mandatory (TNMPVA)</div>
                  <div className="text-[15px] font-semibold text-[#172033] tabular-nums mt-0.5">
                    {legacyAttendance.mandatory_attended} / {legacyAttendance.mandatory_conducted}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                  <div className="text-[12px] font-medium text-[#64748B]">Special (TNSPVA)</div>
                  <div className="text-[15px] font-semibold text-[#172033] tabular-nums mt-0.5">
                    {legacyAttendance.special_attended}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                  <div className="text-[12px] font-medium text-[#64748B]">Total Attended (TAP)</div>
                  <div className="text-[15px] font-semibold text-[#172033] tabular-nums mt-0.5">
                    {legacyAttendance.tap} / {legacyAttendance.conducted}
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                  <div className="text-[12px] font-medium text-[#64748B]">Late Bonus</div>
                  <div className="text-[15px] font-semibold text-[#172033] tabular-nums mt-0.5">
                    +{legacyAttendance.bonus_pct}%
                  </div>
                </div>
                <div className="rounded-lg bg-white border border-emerald-200 p-2.5 col-span-2 sm:col-span-1">
                  <div className="text-[12px] font-medium text-emerald-700">TAPV (%)</div>
                  <div className="text-[15px] font-bold text-emerald-800 tabular-nums mt-0.5">
                    {legacyAttendance.percentage}%
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="primary" size="md" onClick={() => setStep(3)} className="gap-2">
              Continue to Complete Details <ArrowRight className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setLegacyRecord(null);
                setLegacyAttendance(null);
                setStep(1);
                setGeneralError('');
              }}
            >
              Look Up Another UID
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Remaining Fields (No Certificate Upload Needed) */}
      {step === 3 && legacyRecord && (
        <form onSubmit={handleContinueToOtp} noValidate className="space-y-5">
          <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[14px] font-semibold text-[#991B1B]">{legacyRecord.uid}</span>
              <span className="text-[14px] font-semibold text-[#172033] ml-2">{legacyRecord.name}</span>
            </div>
            <span className="text-[13px] font-medium text-[#475569]">
              {legacyRecord.unit_number} &middot; {legacyRecord.department}
            </span>
          </div>

          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-7 space-y-4">
            <h3 className="text-[17px] font-semibold text-[#172033]">Academic &amp; Contact Information</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FloatingInput
                id="legacy_univ_reg_no"
                name="univ_reg_no"
                type="text"
                label="University Register / App No"
                placeholder="Enter University Register No"
                value={form.univ_reg_no}
                onChange={handleFieldChange}
                inputClassName="uppercase"
                required
                error={fieldErrors.univ_reg_no || ''}
              />

              <ModernSelect
                id="legacy_course"
                name="course"
                label="Course"
                value={form.course}
                onChange={handleFieldChange}
                placeholder="Select course"
                options={constants?.COURSES || []}
                required
                error={fieldErrors.course || ''}
              />

              <ModernSelect
                id="legacy_year_of_study"
                name="year_of_study"
                label="Year of Study"
                value={form.year_of_study}
                onChange={handleFieldChange}
                placeholder="Select year"
                options={constants?.YEAR_OF_STUDY || []}
                required
                error={fieldErrors.year_of_study || ''}
              />

              <ModernSelect
                id="legacy_native_state"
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

              <FloatingInput
                id="legacy_email"
                name="email"
                type="email"
                label="Email Address (For Login & OTP)"
                placeholder="you@example.com"
                value={form.email}
                onChange={handleFieldChange}
                required
                error={fieldErrors.email || ''}
              />

              <FloatingInput
                id="legacy_contact_number"
                name="contact_number"
                type="text"
                inputMode="numeric"
                maxLength={10}
                label="Contact Mobile Number"
                placeholder="10-digit mobile number"
                value={form.contact_number}
                onChange={handleFieldChange}
                required
                error={fieldErrors.contact_number || ''}
              />

              <FloatingInput
                id="legacy_alt_contact_number"
                name="alt_contact_number"
                type="text"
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
                id="legacy_blood_group"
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

            <div>
              <FieldLabel htmlFor="legacy_gender" required>Gender</FieldLabel>
              <ChoiceGroup
                id="legacy_gender"
                name="gender"
                variant="cards"
                layout="grid-2"
                value={form.gender}
                onChange={handleFieldChange}
                options={[
                  { value: 'Male', label: 'Male' },
                  { value: 'Female', label: 'Female' },
                  { value: 'Transgender', label: 'Transgender' },
                  { value: 'Prefer not to say', label: 'Prefer not to say' }
                ]}
                error={fieldErrors.gender || ''}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <ModernDatePicker
                id="legacy_dob"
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
                id="legacy_age"
                name="age"
                type="number"
                min={15}
                max={60}
                label="Age"
                value={form.age}
                onChange={handleFieldChange}
                required
                error={fieldErrors.age || ''}
              />
              <FloatingInput
                id="legacy_aadhaar"
                name="aadhaar_number"
                type="text"
                inputMode="numeric"
                maxLength={12}
                autoComplete="off"
                label="Aadhaar Number"
                hint="12 digits"
                placeholder="12-digit Aadhaar"
                value={form.aadhaar_number}
                onChange={handleFieldChange}
                required
                error={fieldErrors.aadhaar_number || ''}
              />
            </div>

            <div className="space-y-3">
              <ModernTextarea
                id="legacy_present_address"
                name="present_address"
                label="Present Address"
                rows={2}
                value={form.present_address}
                onChange={handleFieldChange}
                placeholder="Hostel / Current Residential Address"
                error={fieldErrors.present_address || ''}
                required
              />
              <ModernCheckbox
                id="legacy_is_same_address"
                name="is_same_address"
                variant="switch"
                checked={form.is_same_address}
                onChange={handleFieldChange}
                label="Permanent Address is same as Present Address"
              />
              <ModernTextarea
                id="legacy_permanent_address"
                name="permanent_address"
                label="Permanent Address"
                rows={2}
                readOnly={form.is_same_address}
                value={form.permanent_address}
                onChange={handleFieldChange}
                placeholder="Native/Home Address"
                error={fieldErrors.permanent_address || ''}
                required
              />
            </div>

            <div>
              <FieldLabel required hint={`${form.languages_spoken.length} selected`}>
                Languages Spoken &amp; Written
              </FieldLabel>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {constants?.INDIAN_LANGUAGES?.map((lang) => {
                  const checked = form.languages_spoken.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleArrayItem('languages_spoken', lang)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[13px] font-medium cursor-pointer transition-colors text-left ${
                        checked
                          ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 ${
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
              {fieldErrors.languages_spoken && (
                <p className="text-[13px] text-red-600 mt-1">{fieldErrors.languages_spoken}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="legacy_media">Interested in NSS Media Team?</FieldLabel>
                <ChoiceGroup
                  id="legacy_media"
                  name="interested_in_media"
                  variant="segmented"
                  layout="grid-2"
                  value={form.interested_in_media}
                  onChange={handleFieldChange}
                  options={['No', 'Yes']}
                />
              </div>
              <div>
                <FieldLabel htmlFor="legacy_leadership">Interested in Leadership Roles?</FieldLabel>
                <ChoiceGroup
                  id="legacy_leadership"
                  name="interested_in_leadership"
                  variant="segmented"
                  layout="grid-2"
                  value={form.interested_in_leadership}
                  onChange={handleFieldChange}
                  options={['No', 'Yes']}
                />
              </div>
            </div>

            {form.interested_in_media === 'Yes' && (
              <div>
                <FieldLabel required>Select Media Roles</FieldLabel>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {constants?.MEDIA_ROLES?.map((role) => {
                    const checked = form.media_roles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleArrayItem('media_roles', role)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[13px] font-medium cursor-pointer text-left ${
                          checked
                            ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                        }`}
                      >
                        <Check className={`w-3.5 h-3.5 ${checked ? 'opacity-100' : 'opacity-20'}`} />
                        <span>{role}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <ModernTextarea
              id="legacy_skills"
              name="extra_curricular_skills"
              label="Extra Curricular Skills"
              hint="Optional"
              rows={2}
              value={form.extra_curricular_skills}
              onChange={handleFieldChange}
              placeholder="e.g. Public Speaking, First Aid, Event Management"
            />

            <div className="rounded-xl bg-[#FEF2F2]/70 border border-[#991B1B]/25 p-4">
              <ModernCheckbox
                id="legacy_declaration"
                name="declaration_accepted"
                checked={form.declaration_accepted}
                onChange={handleFieldChange}
                label="I confirm that the above details are accurate and belong to my PU NSS 2026–2028 UID record."
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Button type="submit" variant="primary" size="md" loading={sendingOtp} className="gap-2">
                Send Email Verification OTP <ArrowRight className="w-4 h-4" />
              </Button>
              <Button type="button" variant="secondary" size="md" onClick={() => setStep(2)}>
                Back
              </Button>
            </div>
          </section>
        </form>
      )}

      {/* STEP 4: Verify Email OTP & Auto-Claim */}
      {step === 4 && legacyRecord && (
        <form
          onSubmit={handleVerifyAndClaim}
          className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-7 space-y-5"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[17px] font-semibold text-[#172033]">Verify Your Email with OTP</h3>
              <p className="text-[14px] text-[#64748B] mt-0.5">
                Enter the 6-digit verification code sent to <strong>{form.email}</strong>. Your UID{' '}
                <span className="font-mono text-[#991B1B]">{legacyRecord.uid}</span> will be activated immediately.
              </p>
            </div>
          </div>

          <FloatingInput
            id="legacy_otp_input"
            name="otp"
            type="text"
            inputMode="numeric"
            maxLength={6}
            label="6-Digit Verification OTP"
            placeholder="Enter 6-digit OTP"
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputClassName="font-mono tracking-widest text-[18px]"
            required
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={verifyingAndClaiming}
              className="gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Verify &amp; Submit Claim
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={sendingOtp}
              onClick={sendOtpRequest}
            >
              Resend OTP
            </Button>
            <Button type="button" variant="ghost" size="md" onClick={() => setStep(3)}>
              Change Email
            </Button>
          </div>
        </form>
      )}

      {/* STEP 5: Submitted (Pending Admin Approval) or Selected */}
      {step === 5 && claimedResult && (
        <div
          className={`bg-white rounded-2xl border shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 sm:p-8 text-center space-y-5 ${
            claimedResult.pendingApproval || claimedResult.status === 'Active'
              ? 'border-amber-200'
              : 'border-emerald-200'
          }`}
        >
          <div
            className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
              claimedResult.pendingApproval || claimedResult.status === 'Active'
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {claimedResult.pendingApproval || claimedResult.status === 'Active' ? (
              <Clock className="w-7 h-7" />
            ) : (
              <CheckCircle2 className="w-7 h-7" />
            )}
          </div>

          <div className="space-y-2">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-medium border ${
                claimedResult.pendingApproval || claimedResult.status === 'Active'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {claimedResult.pendingApproval || claimedResult.status === 'Active'
                ? 'Submitted · Pending Admin Approval'
                : 'Selected & Activated'}
            </span>
            <h3 className="text-[22px] font-semibold text-[#172033]">
              Claim Submitted, {claimedResult.registration?.applicant_name}!
            </h3>
            <p className="text-[15px] text-[#475569] max-w-lg mx-auto">
              {claimedResult.pendingApproval || claimedResult.status === 'Active' ? (
                <>
                  Your UID{' '}
                  <span className="font-mono font-semibold text-[#991B1B]">
                    {claimedResult.registrationId}
                  </span>{' '}
                  ({claimedResult.registration?.unit_number}) has been submitted for{' '}
                  <strong>NSS Admin approval</strong>. Once approved by the Admin, your temporary
                  login password will be sent to your verified email address.
                </>
              ) : (
                <>
                  Your UID{' '}
                  <span className="font-mono font-semibold text-[#991B1B]">
                    {claimedResult.registrationId}
                  </span>{' '}
                  has been activated in <strong>{claimedResult.registration?.unit_number}</strong>.
                </>
              )}
            </p>
            {(claimedResult.attendance || legacyAttendance) && (
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-2 text-[13px] font-medium text-emerald-900 tabular-nums mt-2">
                <span>
                  Attended:{' '}
                  <strong>
                    {(claimedResult.attendance || legacyAttendance).tap} /{' '}
                    {(claimedResult.attendance || legacyAttendance).conducted}
                  </strong>
                </span>
                {(claimedResult.attendance || legacyAttendance).bonus_pct > 0 && (
                  <span>
                    · Bonus: <strong>+{(claimedResult.attendance || legacyAttendance).bonus_pct}%</strong>
                  </span>
                )}
                <span>
                  · TAPV: <strong>{(claimedResult.attendance || legacyAttendance).percentage}%</strong>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {claimedResult.pendingApproval || claimedResult.status === 'Active' ? (
              <Button asChild variant="primary" size="md" className="gap-2">
                <Link to="/track-registration">
                  <Search className="w-4 h-4" />
                  Track Approval Status
                </Link>
              </Button>
            ) : (
              <Button asChild variant="primary" size="md" className="gap-2">
                <Link to="/login">
                  <KeyRound className="w-4 h-4" />
                  Sign In to Portal
                </Link>
              </Button>
            )}
            <Button asChild variant="secondary" size="md" className="gap-2">
              <a
                href={`/api/track/${encodeURIComponent(claimedResult.registrationId)}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="w-4 h-4" />
                Download PDF Receipt
              </a>
            </Button>
            <Button asChild variant="ghost" size="md">
              <Link to={`/success/${encodeURIComponent(claimedResult.registrationId)}`}>
                View Confirmation Slip
              </Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
