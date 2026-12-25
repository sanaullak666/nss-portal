import { Check } from 'lucide-react';
import AlertBanner from './AlertBanner';
import ChoiceGroup from './ChoiceGroup';
import FieldLabel from './FieldLabel';
import FileDropzone from './FileDropzone';
import FloatingInput from './FloatingInput';
import GlassModal from './GlassModal';
import ModernCheckbox from './ModernCheckbox';
import ModernDatePicker from './ModernDatePicker';
import ModernSelect from './ModernSelect';
import ModernTextarea from './ModernTextarea';
import { Button } from '@/components/ui/button';

export function parseRegistrationListValue(val) {
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [];
      } catch (e) {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export function formatRegistrationDob(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export function calculateAgeFromDob(dobStr) {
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

export function resolveUnitForDept(dept, deptUnitMap) {
  if (!dept || !deptUnitMap) return '';
  for (const [unit, depts] of Object.entries(deptUnitMap)) {
    if (depts.includes(dept)) return unit;
  }
  return '';
}

export const EMPTY_APPLICANT_FORM = {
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
  unit_number: '',
  course: '',
  year_of_study: '',
  present_address: '',
  permanent_address: '',
  is_same_address: false,
  languages_spoken: [],
  is_previous_volunteer: 'No',
  interested_in_media: 'No',
  media_roles: [],
  extra_curricular_skills: '',
  interested_in_leadership: 'No'
};

export function buildApplicantFormFromReg(reg, deptUnitMap) {
  const dobFormatted = formatRegistrationDob(reg?.dob);
  const mappedUnit =
    resolveUnitForDept(reg?.department, deptUnitMap) || reg?.unit_number || '';
  return {
    applicant_name: reg?.applicant_name || '',
    univ_reg_no: reg?.univ_reg_no || '',
    email: reg?.email || '',
    contact_number: reg?.contact_number || '',
    alt_contact_number: reg?.alt_contact_number || '',
    gender: reg?.gender || '',
    dob: dobFormatted,
    age:
      reg?.age !== undefined && reg?.age !== null
        ? String(reg.age)
        : calculateAgeFromDob(dobFormatted),
    blood_group: reg?.blood_group || '',
    aadhaar_number: '',
    native_state: reg?.native_state || '',
    department: reg?.department || '',
    unit_number: mappedUnit,
    course: reg?.course || '',
    year_of_study: reg?.year_of_study || '',
    present_address: reg?.present_address || '',
    permanent_address: reg?.permanent_address || '',
    is_same_address: Boolean(reg?.is_same_address),
    languages_spoken: parseRegistrationListValue(reg?.languages_spoken),
    is_previous_volunteer: reg?.is_previous_volunteer || 'No',
    interested_in_media: reg?.interested_in_media || 'No',
    media_roles: parseRegistrationListValue(reg?.media_roles),
    extra_curricular_skills: reg?.extra_curricular_skills || '',
    interested_in_leadership: reg?.interested_in_leadership || 'No'
  };
}

export default function ApplicantFormModal({
  formModal,
  onClose,
  savingForm,
  modalError,
  applicantForm,
  onFieldChange,
  onToggleArrayItem,
  certificateFile,
  certFileError,
  onCertFileChange,
  onSubmit,
  constants,
  isAdmin,
  userUnitNumber,
  entityLabel = 'Applicant',
  createSubtitle = 'Create a volunteer application with all registration details.'
}) {
  const formId = 'applicant-full-form';

  return (
    <GlassModal
      open={Boolean(formModal)}
      onClose={() => !savingForm && onClose()}
      busy={savingForm}
      title={
        formModal
          ? formModal.mode === 'create'
            ? `Add New ${entityLabel}`
            : `Edit ${entityLabel} ${formModal.reg.registration_id}`
          : ''
      }
      subtitle={
        formModal
          ? formModal.mode === 'create'
            ? createSubtitle
            : 'Update any registration detail (auto-syncs unit and volunteer profile).'
          : ''
      }
      size="4xl"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={savingForm}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            loading={savingForm}
            disabled={Boolean(certFileError)}
          >
            {savingForm
              ? 'Saving...'
              : formModal?.mode === 'create'
              ? `Create ${entityLabel}`
              : 'Save All Changes'}
          </Button>
        </div>
      }
    >
      {formModal && (
        <>
          {modalError && <AlertBanner type="error">{modalError}</AlertBanner>}

          <form
            id={formId}
            onSubmit={onSubmit}
            className="space-y-6 text-[15px] font-normal"
          >
            {/* Personal & Contact */}
            <div className="space-y-4">
              <h3 className="text-[17px] font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-2">
                Personal &amp; Contact Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <FloatingInput
                    id="modal_applicant_name"
                    name="applicant_name"
                    type="text"
                    label="Full Name"
                    value={applicantForm.applicant_name}
                    onChange={onFieldChange}
                    required
                  />
                </div>
                <FloatingInput
                  id="modal_univ_reg_no"
                  name="univ_reg_no"
                  type="text"
                  label="Univ Reg / App No"
                  value={applicantForm.univ_reg_no}
                  onChange={onFieldChange}
                  inputClassName="uppercase"
                  required
                />
                <FloatingInput
                  id="modal_email"
                  type="email"
                  name="email"
                  label="Email Address"
                  value={applicantForm.email}
                  onChange={onFieldChange}
                  required
                />
                <FloatingInput
                  id="modal_contact"
                  name="contact_number"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  label="Mobile Number"
                  value={applicantForm.contact_number}
                  onChange={onFieldChange}
                  inputClassName="tabular-nums"
                  required
                />
                <FloatingInput
                  id="modal_alt_contact"
                  name="alt_contact_number"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  label="Alternate Mobile"
                  hint="Optional"
                  placeholder="10 digits"
                  value={applicantForm.alt_contact_number}
                  onChange={onFieldChange}
                  inputClassName="tabular-nums"
                />
                <ModernDatePicker
                  id="modal_dob"
                  name="dob"
                  label="Date of Birth"
                  value={applicantForm.dob}
                  onChange={onFieldChange}
                  maxDate={new Date().toISOString().slice(0, 10)}
                  defaultViewYear={2004}
                  required
                />
                <FloatingInput
                  id="modal_age"
                  type="number"
                  name="age"
                  min={15}
                  max={60}
                  label="Age"
                  hint="Years"
                  value={applicantForm.age}
                  onChange={onFieldChange}
                  inputClassName="tabular-nums"
                  required
                />
                <ModernSelect
                  id="modal_blood_group"
                  name="blood_group"
                  label="Blood Group"
                  value={applicantForm.blood_group}
                  onChange={onFieldChange}
                  placeholder="Select blood group"
                  options={constants?.BLOOD_GROUPS || []}
                  required
                />
                <div className="sm:col-span-2 lg:col-span-2">
                  <FieldLabel htmlFor="modal_gender" required>
                    Gender
                  </FieldLabel>
                  <ChoiceGroup
                    id="modal_gender"
                    name="gender"
                    variant="cards"
                    value={applicantForm.gender}
                    onChange={onFieldChange}
                    options={[
                      { value: 'Male', label: 'Male' },
                      { value: 'Female', label: 'Female' },
                      { value: 'Transgender', label: 'Transgender' }
                    ]}
                  />
                </div>
                <FloatingInput
                  id="modal_aadhaar"
                  name="aadhaar_number"
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  label={
                    formModal.mode === 'create'
                      ? 'Aadhaar Number (12 digits)'
                      : `Replace Aadhaar (${formModal.reg.aadhaar_masked})`
                  }
                  value={applicantForm.aadhaar_number}
                  onChange={onFieldChange}
                  placeholder={
                    formModal.mode === 'create'
                      ? '12 numeric digits'
                      : 'Leave blank to keep existing'
                  }
                  inputClassName="tabular-nums"
                  required={formModal.mode === 'create'}
                />
                <div className="sm:col-span-2 lg:col-span-3">
                  <ModernSelect
                    id="modal_native_state"
                    name="native_state"
                    label="Native State / UT"
                    value={applicantForm.native_state}
                    onChange={onFieldChange}
                    placeholder="Select native state / UT"
                    options={constants?.NATIVE_STATES || []}
                    searchable
                    required
                  />
                </div>
              </div>
            </div>

            {/* Academic & Unit */}
            <div className="space-y-4">
              <h3 className="text-[17px] font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-2">
                Academic &amp; Unit Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ModernSelect
                  id="modal_dept"
                  name="department"
                  label="Department / Centre"
                  value={applicantForm.department}
                  onChange={onFieldChange}
                  placeholder="Search & select department"
                  groups={isAdmin ? Object.entries(constants?.DEPARTMENT_UNIT_MAP || {}) : null}
                  options={
                    isAdmin ? [] : constants?.DEPARTMENT_UNIT_MAP?.[userUnitNumber] || []
                  }
                  searchable
                  required
                />
                <FloatingInput
                  id="modal_unit"
                  readOnly
                  label="Mapped NSS Unit"
                  hint="Auto-mapped"
                  value={applicantForm.unit_number}
                  placeholder="Auto-mapped from department"
                  inputClassName="text-[#991B1B]"
                  required
                />
                <ModernSelect
                  id="modal_course"
                  name="course"
                  label="Course / Programme"
                  value={applicantForm.course}
                  onChange={onFieldChange}
                  placeholder="Select course"
                  options={constants?.COURSES || []}
                  searchable
                  required
                />
                <ModernSelect
                  id="modal_year"
                  name="year_of_study"
                  label="Year of Study"
                  value={applicantForm.year_of_study}
                  onChange={onFieldChange}
                  placeholder="Select year"
                  options={constants?.YEAR_OF_STUDY || []}
                  required
                />
              </div>
            </div>

            {/* Addresses */}
            <div className="space-y-4">
              <h3 className="text-[17px] font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-2">
                Address Information
              </h3>
              <div className="space-y-3">
                <ModernCheckbox
                  name="is_same_address"
                  variant="switch"
                  checked={applicantForm.is_same_address}
                  onChange={onFieldChange}
                  label="Permanent address is same as present address"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ModernTextarea
                    id="modal_present_addr"
                    name="present_address"
                    label="Present Address"
                    rows={2}
                    value={applicantForm.present_address}
                    onChange={onFieldChange}
                    required
                  />
                  <ModernTextarea
                    id="modal_perm_addr"
                    name="permanent_address"
                    label="Permanent Address"
                    rows={2}
                    disabled={applicantForm.is_same_address}
                    value={
                      applicantForm.is_same_address
                        ? applicantForm.present_address
                        : applicantForm.permanent_address
                    }
                    onChange={onFieldChange}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Languages Spoken */}
            <div className="space-y-2.5">
              <FieldLabel required hint={`${applicantForm.languages_spoken.length} selected`}>
                Languages Spoken
              </FieldLabel>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-44 overflow-y-auto border border-[#E2E8F0] rounded-xl p-3 bg-[#F8FAFC]">
                {constants?.INDIAN_LANGUAGES?.map((lang) => {
                  const checked = applicantForm.languages_spoken.includes(lang);
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => onToggleArrayItem('languages_spoken', lang)}
                      className={`flex items-center gap-2 text-[14px] px-2.5 py-2 rounded-lg border cursor-pointer transition-colors text-left ${
                        checked
                          ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B] font-semibold'
                          : 'bg-white border-[#E2E8F0] text-[#334155] hover:border-[#CBD5E1] font-normal'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                          checked ? 'bg-[#991B1B] border-[#991B1B] text-white' : 'bg-white border-[#CBD5E1]'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                      </span>
                      <span className="truncate">{lang}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* NSS Experience, Media, Leadership & Skills */}
            <div className="space-y-4">
              <h3 className="text-[17px] font-semibold text-[#0F172A] border-b border-[#E2E8F0] pb-2">
                NSS Background, Media &amp; Skills
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <FieldLabel htmlFor="modal_prev_vol" required>
                    Previous NSS Volunteer?
                  </FieldLabel>
                  <ChoiceGroup
                    id="modal_prev_vol"
                    name="is_previous_volunteer"
                    variant="segmented"
                    value={applicantForm.is_previous_volunteer}
                    onChange={onFieldChange}
                    layout="grid-2"
                    options={['No', 'Yes']}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="modal_media" required>
                    Interested in Media?
                  </FieldLabel>
                  <ChoiceGroup
                    id="modal_media"
                    name="interested_in_media"
                    variant="segmented"
                    value={applicantForm.interested_in_media}
                    onChange={onFieldChange}
                    layout="grid-2"
                    options={['No', 'Yes']}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="modal_leader" required>
                    Interested in Leadership?
                  </FieldLabel>
                  <ChoiceGroup
                    id="modal_leader"
                    name="interested_in_leadership"
                    variant="segmented"
                    value={applicantForm.interested_in_leadership}
                    onChange={onFieldChange}
                    layout="grid-2"
                    options={['No', 'Yes']}
                  />
                </div>
              </div>

              {applicantForm.is_previous_volunteer === 'Yes' && (
                <FileDropzone
                  id="modal_certificate_upload"
                  accept=".pdf,.jpg,.jpeg,.png"
                  file={certificateFile}
                  onChange={onCertFileChange}
                  error={certFileError}
                  title={
                    formModal.mode === 'create'
                      ? 'Upload Previous NSS Certificate *'
                      : 'Upload Replacement Certificate (Optional)'
                  }
                  subtitle="PDF, JPG, PNG · Max 150 KB"
                  existingUrl={
                    formModal.mode === 'edit' && formModal.reg.has_certificate
                      ? `/api/applicants/${formModal.reg.id}/certificate`
                      : null
                  }
                  existingLabel="View Current Certificate"
                />
              )}

              {applicantForm.interested_in_media === 'Yes' && (
                <div className="space-y-1.5">
                  <FieldLabel>Media Roles</FieldLabel>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {constants?.MEDIA_ROLES?.map((role) => {
                      const checked = applicantForm.media_roles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() => onToggleArrayItem('media_roles', role)}
                          className={`flex items-center gap-2 text-[14px] px-2.5 py-2 rounded-lg border cursor-pointer transition-colors text-left ${
                            checked
                              ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B] font-semibold'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-white font-normal'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                              checked ? 'bg-[#991B1B] border-[#991B1B] text-white' : 'bg-white border-[#CBD5E1]'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                          </span>
                          <span className="truncate">{role}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <ModernTextarea
                id="modal_skills"
                name="extra_curricular_skills"
                label="Extra Curricular Skills / Hobbies"
                hint="Optional"
                rows={2}
                value={applicantForm.extra_curricular_skills}
                onChange={onFieldChange}
                placeholder="Sports, Music, Photography, Public Speaking, etc."
              />
            </div>
          </form>
        </>
      )}
    </GlassModal>
  );
}
