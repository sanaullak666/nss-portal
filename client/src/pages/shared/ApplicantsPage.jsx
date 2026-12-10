import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Lock,
  MailWarning,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  X,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import FieldLabel from '../../components/ui/FieldLabel';
import ModernCheckbox from '../../components/ui/ModernCheckbox';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';

function parseListValue(val) {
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

function formatDobForInput(val) {
  if (!val) return '';
  if (typeof val === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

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

function resolveUnitForDept(dept, deptUnitMap) {
  if (!dept || !deptUnitMap) return '';
  for (const [unit, depts] of Object.entries(deptUnitMap)) {
    if (depts.includes(dept)) return unit;
  }
  return '';
}

const EMPTY_APPLICANT_FORM = {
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

export default function ApplicantsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [constants, setConstants] = useState(null);
  const [acceptingRegistrations, setAcceptingRegistrations] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [stats, setStats] = useState({ totalSelected: 0, totalRejected: 0, totalActive: 0 });
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalCount: 0 });
  const [filters, setFilters] = useState({
    search: '',
    statusFilter: '',
    unit: '',
    department: '',
    course: '',
    year_of_study: '',
    gender: '',
    interested_in_media: '',
    interested_in_leadership: '',
    page: 1
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [viewReg, setViewReg] = useState(null);
  const [formModal, setFormModal] = useState(null); // null | { mode: 'create' } | { mode: 'edit', reg }
  const [applicantForm, setApplicantForm] = useState(EMPTY_APPLICANT_FORM);
  const [certificateFile, setCertificateFile] = useState(null);
  const [certFileError, setCertFileError] = useState('');
  const [modalError, setModalError] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  const loadMeta = useCallback(async ({ silent = false } = {}) => {
    try {
      const [cRes, sRes] = await Promise.all([
        api.get('/constants', { background: silent }),
        api.get('/portal-settings', { background: silent })
      ]);
      setConstants(cRes.data?.constants || null);
      setAcceptingRegistrations(Boolean(sRes.data?.acceptingRegistrations));
    } catch (e) {}
  }, []);

  const loadApplicants = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const params = {};
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== '' && v !== null && v !== undefined) params[k] = v;
        });
        const res = await api.get('/applicants', { params, background: silent });
        setRegistrations(res.data?.registrations || []);
        setStats(res.data?.selectionStats || { totalSelected: 0, totalRejected: 0, totalActive: 0 });
        setPagination(res.data?.pagination || { currentPage: 1, totalPages: 1, totalCount: 0 });
        if (!silent) {
          setSelectedIds([]);
        }
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load applicants.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  useAutoRefresh(
    () => {
      loadMeta({ silent: true });
      return loadApplicants({ silent: true });
    },
    { enabled: !formModal && !viewReg && !actionLoading && selectedIds.length === 0 }
  );

  const updateFilter = (key, val) => {
    setFilters((prev) => ({
      ...prev,
      [key]: val,
      page: key === 'page' ? val : 1
    }));
  };

  const togglePortalStatus = async () => {
    setError('');
    setNotice('');
    try {
      const res = await api.patch('/portal-settings/registrations', {
        acceptingRegistrations: !acceptingRegistrations
      });
      setAcceptingRegistrations(Boolean(res.data?.acceptingRegistrations));
      setNotice(
        `Public registration portal is now ${
          res.data?.acceptingRegistrations ? 'OPEN (Accepting Responses)' : 'CLOSED'
        }.`
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to toggle portal status.');
    }
  };

  const handleStatusChange = async (reg, newStatus, confirmOverride = false) => {
    setError('');
    setNotice('');
    setActionLoading(true);
    try {
      const res = await api.post(`/applicants/${reg.id}/status`, {
        status: newStatus,
        confirmOverride
      });
      const data = res.data;
      if (data.emailSent === false) {
        setNotice(
          `Updated ${reg.registration_id} to ${newStatus}, but email delivery failed (${data.emailError}). Click Resend Credentials to retry.`
        );
      } else {
        setNotice(`Updated ${reg.registration_id} status to ${newStatus}.`);
      }
      await loadApplicants();
    } catch (err) {
      const data = err.response?.data;
      if (data?.requiresAdminConfirm && isAdmin) {
        if (
          window.confirm(
            `A volunteer account already exists for ${reg.applicant_name}. Changing status to ${newStatus} will deactivate their volunteer login. Proceed?`
          )
        ) {
          await handleStatusChange(reg, newStatus, true);
          return;
        }
      }
      setError(data?.error || 'Failed to update applicant status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkStatus = async (status) => {
    if (selectedIds.length === 0) return;
    setError('');
    setNotice('');
    setActionLoading(true);
    try {
      const res = await api.post('/applicants/bulk-status', {
        ids: selectedIds,
        status
      });
      const d = res.data;
      setNotice(
        `Bulk ${status}: ${d.succeeded} succeeded, ${d.failed} failed${
          d.emailFailures ? ` (${d.emailFailures} email delivery failures — use Resend on affected rows)` : ''
        }.`
      );
      await loadApplicants();
    } catch (err) {
      setError(err.response?.data?.error || 'Bulk status update failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResendCredentials = async (reg) => {
    setError('');
    setNotice('');
    setActionLoading(true);
    try {
      const res = await api.post(`/applicants/${reg.id}/resend-credentials`);
      if (res.data.emailSent) {
        setNotice(`Credentials reissued and emailed to ${reg.email}.`);
      } else {
        setError(res.data.message || 'Email delivery failed.');
      }
      await loadApplicants();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to resend credentials.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (reg) => {
    if (!window.confirm(`Permanently delete registration ${reg.registration_id} (${reg.applicant_name})?`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await api.delete(`/applicants/${reg.id}`);
      setNotice(`Deleted registration ${reg.registration_id}.`);
      await loadApplicants();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete applicant.');
    }
  };

  const openCreateModal = () => {
    setModalError('');
    setCertFileError('');
    setCertificateFile(null);
    setApplicantForm({
      ...EMPTY_APPLICANT_FORM,
      unit_number: !isAdmin ? user?.unit_number || '' : ''
    });
    setFormModal({ mode: 'create' });
  };

  const openEditModal = (reg) => {
    setModalError('');
    setCertFileError('');
    setCertificateFile(null);
    const dobFormatted = formatDobForInput(reg.dob);
    const mappedUnit = resolveUnitForDept(reg.department, constants?.DEPARTMENT_UNIT_MAP) || reg.unit_number || '';
    setApplicantForm({
      applicant_name: reg.applicant_name || '',
      univ_reg_no: reg.univ_reg_no || '',
      email: reg.email || '',
      contact_number: reg.contact_number || '',
      alt_contact_number: reg.alt_contact_number || '',
      gender: reg.gender || '',
      dob: dobFormatted,
      age: reg.age !== undefined && reg.age !== null ? String(reg.age) : calculateAgeFromDob(dobFormatted),
      blood_group: reg.blood_group || '',
      aadhaar_number: '',
      native_state: reg.native_state || '',
      department: reg.department || '',
      unit_number: mappedUnit,
      course: reg.course || '',
      year_of_study: reg.year_of_study || '',
      present_address: reg.present_address || '',
      permanent_address: reg.permanent_address || '',
      is_same_address: Boolean(reg.is_same_address),
      languages_spoken: parseListValue(reg.languages_spoken),
      is_previous_volunteer: reg.is_previous_volunteer || 'No',
      interested_in_media: reg.interested_in_media || 'No',
      media_roles: parseListValue(reg.media_roles),
      extra_curricular_skills: reg.extra_curricular_skills || '',
      interested_in_leadership: reg.interested_in_leadership || 'No'
    });
    setFormModal({ mode: 'edit', reg });
  };

  const handleApplicantFieldChange = (e) => {
    const { name, value, type, checked } = e.target;
    setApplicantForm((prev) => {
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

      if (name === 'department') {
        next.unit_number = resolveUnitForDept(processed, constants?.DEPARTMENT_UNIT_MAP);
      }

      if (name === 'is_previous_volunteer' && processed !== 'Yes') {
        setCertificateFile(null);
        setCertFileError('');
      }

      if (name === 'interested_in_media' && processed !== 'Yes') {
        next.media_roles = [];
      }

      return next;
    });
  };

  const toggleFormArrayItem = (field, item) => {
    setApplicantForm((prev) => {
      const list = prev[field] || [];
      const exists = list.includes(item);
      return {
        ...prev,
        [field]: exists ? list.filter((x) => x !== item) : [...list, item]
      };
    });
  };

  const handleCertFileChange = (e) => {
    const file = e.target.files?.[0];
    setCertFileError('');
    if (!file) {
      setCertificateFile(null);
      return;
    }
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setCertFileError('Only PDF, JPG, JPEG, and PNG files are allowed.');
      e.target.value = '';
      setCertificateFile(null);
      return;
    }
    if (file.size > 150 * 1024) {
      setCertFileError(`File exceeds 150 KB limit (${(file.size / 1024).toFixed(1)} KB).`);
      e.target.value = '';
      setCertificateFile(null);
      return;
    }
    setCertificateFile(file);
  };

  const handleApplicantFormSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    setError('');
    setNotice('');

    if (!applicantForm.languages_spoken || applicantForm.languages_spoken.length === 0) {
      setModalError('Please select at least one language spoken.');
      return;
    }

    if (
      formModal?.mode === 'create' &&
      applicantForm.is_previous_volunteer === 'Yes' &&
      !certificateFile
    ) {
      setModalError('Certificate file is required for previous NSS volunteers.');
      return;
    }

    setSavingForm(true);
    try {
      const fd = new FormData();
      fd.append('applicant_name', applicantForm.applicant_name.trim());
      fd.append('univ_reg_no', applicantForm.univ_reg_no.trim().toUpperCase());
      fd.append('email', applicantForm.email.trim());
      fd.append('contact_number', applicantForm.contact_number.trim());
      fd.append('alt_contact_number', applicantForm.alt_contact_number.trim());
      fd.append('gender', applicantForm.gender);
      fd.append('dob', applicantForm.dob);
      fd.append('age', applicantForm.age);
      fd.append('blood_group', applicantForm.blood_group);
      if (applicantForm.aadhaar_number.trim()) {
        fd.append('aadhaar_number', applicantForm.aadhaar_number.trim());
      }
      fd.append('native_state', applicantForm.native_state);
      fd.append('department', applicantForm.department);
      fd.append('unit_number', applicantForm.unit_number);
      fd.append('course', applicantForm.course);
      fd.append('year_of_study', applicantForm.year_of_study);
      fd.append('present_address', applicantForm.present_address.trim());
      fd.append(
        'permanent_address',
        (applicantForm.is_same_address
          ? applicantForm.present_address
          : applicantForm.permanent_address
        ).trim()
      );
      fd.append('is_same_address', applicantForm.is_same_address ? '1' : '0');
      fd.append('languages_spoken', JSON.stringify(applicantForm.languages_spoken));
      fd.append('is_previous_volunteer', applicantForm.is_previous_volunteer);
      fd.append('interested_in_media', applicantForm.interested_in_media);
      fd.append(
        'media_roles',
        JSON.stringify(applicantForm.interested_in_media === 'Yes' ? applicantForm.media_roles : [])
      );
      fd.append('extra_curricular_skills', applicantForm.extra_curricular_skills.trim());
      fd.append('interested_in_leadership', applicantForm.interested_in_leadership);
      fd.append('declaration_accepted', '1');

      if (applicantForm.is_previous_volunteer === 'Yes' && certificateFile) {
        fd.append('certificate', certificateFile);
      }

      if (formModal?.mode === 'create') {
        const res = await api.post('/applicants', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        setNotice(
          `Added applicant ${res.data?.registration?.registration_id || ''} successfully.`
        );
      } else {
        await api.put(`/applicants/${formModal.reg.id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        setNotice(`Updated ${formModal.reg.registration_id} successfully.`);
      }

      setFormModal(null);
      await loadApplicants();
    } catch (err) {
      setModalError(err.response?.data?.error || 'Failed to save applicant details.');
    } finally {
      setSavingForm(false);
    }
  };

  const toggleAllVisible = () => {
    if (selectedIds.length === registrations.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(registrations.map((r) => r.id));
    }
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exportUrl = (type) => {
    const u = !isAdmin ? user?.unit_number : filters.unit;
    return `/api/applicants/export/excel?type=${type}${u ? `&unit=${encodeURIComponent(u)}` : ''}`;
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          {
            label: acceptingRegistrations ? 'Portal: Open' : 'Portal: Closed',
            tone: acceptingRegistrations ? 'success' : 'danger',
            dot: acceptingRegistrations
          },
          { label: isAdmin ? 'Scope: All NSS Units' : `Scope: ${user?.unit_number}` }
        ]}
        title="Applicants & Volunteer Selection"
        subtitle={
          isAdmin
            ? 'Review applications, verify records, and manage student selection across all Pondicherry University NSS units.'
            : `Review and manage NSS volunteer applications scoped to ${user?.unit_number}.`
        }
        actions={
          <>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold cursor-pointer transition-colors duration-150"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} /> Add Applicant
            </button>
            <button
              type="button"
              onClick={togglePortalStatus}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors duration-150 ${
                acceptingRegistrations
                  ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/35 hover:bg-emerald-500/30'
                  : 'bg-[#C81E2B]/25 text-red-100 border-red-400/35 hover:bg-[#C81E2B]/35'
              }`}
            >
              {acceptingRegistrations ? (
                <Unlock className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Lock className="w-4 h-4" strokeWidth={1.5} />
              )}
              Portal: {acceptingRegistrations ? 'Open' : 'Closed'}
            </button>
          </>
        }
      />

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Active / Under Review"
          value={stats.totalActive}
          subtext="Pending selection decision"
          icon={ClipboardList}
          tone="navy"
        />
        <StatCard
          label="Selected Volunteers"
          value={stats.totalSelected}
          subtext="Approved NSS unit roster"
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          label="Rejected"
          value={stats.totalRejected}
          subtext="Not shortlisted this cycle"
          icon={XCircle}
          tone="crimson"
        />
      </div>

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Filters & Exports */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" strokeWidth={1.5} />
            <input
              type="text"
              placeholder="Search name, ID, email"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] pl-9 pr-3 py-2.5 text-sm"
            />
          </div>

          <ModernSelect
            highlightActive
            value={filters.statusFilter}
            onChange={(e) => updateFilter('statusFilter', e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'Active', label: 'Active (Under Review)' },
              { value: 'Selected', label: 'Selected' },
              { value: 'Rejected', label: 'Rejected' }
            ]}
          />

          {isAdmin && (
            <ModernSelect
              highlightActive
              value={filters.unit}
              onChange={(e) => updateFilter('unit', e.target.value)}
              options={[
                { value: '', label: 'All NSS Units' },
                ...(constants?.UNITS || []).map((u) => ({ value: u, label: u }))
              ]}
            />
          )}

          <ModernSelect
            highlightActive
            searchable
            value={filters.department}
            onChange={(e) => updateFilter('department', e.target.value)}
            options={[
              { value: '', label: 'All Departments' },
              ...(constants?.DEPARTMENTS || []).map((d) => ({ value: d, label: d }))
            ]}
          />

          <ModernSelect
            highlightActive
            searchable
            value={filters.course}
            onChange={(e) => updateFilter('course', e.target.value)}
            options={[
              { value: '', label: 'All Courses' },
              ...(constants?.COURSES || []).map((c) => ({ value: c, label: c }))
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.year_of_study}
            onChange={(e) => updateFilter('year_of_study', e.target.value)}
            options={[
              { value: '', label: 'All Years' },
              ...(constants?.YEAR_OF_STUDY || []).map((y) => ({ value: y, label: y }))
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.gender}
            onChange={(e) => updateFilter('gender', e.target.value)}
            options={[
              { value: '', label: 'All Genders' },
              { value: 'Male', label: 'Male' },
              { value: 'Female', label: 'Female' },
              { value: 'Transgender', label: 'Transgender' }
            ]}
          />

          <div className="grid grid-cols-2 gap-2">
            <ModernSelect
              highlightActive
              value={filters.interested_in_media}
              onChange={(e) => updateFilter('interested_in_media', e.target.value)}
              options={[
                { value: '', label: 'Media: All' },
                { value: 'Yes', label: 'Media: Yes' },
                { value: 'No', label: 'Media: No' }
              ]}
            />
            <ModernSelect
              highlightActive
              value={filters.interested_in_leadership}
              onChange={(e) => updateFilter('interested_in_leadership', e.target.value)}
              options={[
                { value: '', label: 'Leader: All' },
                { value: 'Yes', label: 'Leader: Yes' },
                { value: 'No', label: 'Leader: No' }
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <>
                <span className="text-xs font-bold text-[#0F1F5C]">
                  {selectedIds.length} selected:
                </span>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleBulkStatus('Selected')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Bulk Select
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => handleBulkStatus('Rejected')}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Bulk Reject
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={exportUrl('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Export All
            </a>
            <a
              href={exportUrl('selected')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Selected Excel
            </a>
            <a
              href={exportUrl('rejected')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-bold text-red-800 hover:bg-red-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Rejected Excel
            </a>
            <a
              href={exportUrl('active')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-bold text-sky-800 hover:bg-sky-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Active Excel
            </a>
          </div>
        </div>
      </div>

      {/* Mobile Card List + Desktop Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        {/* Mobile Cards (320px - 767px) */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <ModernCheckbox
              ariaLabel="Select all applicants on page"
              checked={registrations.length > 0 && selectedIds.length === registrations.length}
              onChange={toggleAllVisible}
              label="Select all on page"
            />
            <span className="tabular-nums">{registrations.length} shown</span>
          </div>
          {loading ? (
            <div className="py-10 text-center text-sm text-[#64748B]">Loading applicants</div>
          ) : registrations.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              No applicants match the current filters
            </div>
          ) : (
            registrations.map((reg) => (
              <div key={reg.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <ModernCheckbox
                      ariaLabel={`Select ${reg.applicant_name}`}
                      checked={selectedIds.includes(reg.id)}
                      onChange={() => toggleOne(reg.id)}
                      className="mt-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A] text-sm truncate">
                        {reg.applicant_name}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#0F1F5C] mt-0.5 break-all">
                        <span className="font-semibold text-[#C81E2B]">{reg.registration_id}</span> &middot;{' '}
                        {reg.unit_number}
                      </div>
                      <div className="text-xs text-[#475569] mt-0.5">
                        {reg.course} &middot; {reg.department} ({reg.year_of_study})
                      </div>
                      <div className="text-xs text-[#64748B] truncate">{reg.email}</div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      reg.status === 'Selected'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : reg.status === 'Rejected'
                        ? 'bg-red-50 text-red-800 border-red-200'
                        : 'bg-[#EEF2FF] text-[#0F1F5C] border-[#0F1F5C]/15'
                    }`}
                  >
                    {reg.status}
                  </span>
                </div>

                {reg.status === 'Selected' && reg.volunteer_id && !reg.credentials_email_sent && (
                  <button
                    type="button"
                    onClick={() => handleResendCredentials(reg)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg cursor-pointer hover:bg-amber-100"
                  >
                    <MailWarning className="w-3.5 h-3.5" strokeWidth={1.5} /> Resend credentials email
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {reg.status !== 'Selected' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleStatusChange(reg, 'Selected')}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Select
                    </button>
                  )}
                  {reg.status !== 'Rejected' && (
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleStatusChange(reg, 'Rejected')}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewReg(reg)}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] hover:bg-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.5} /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(reg)}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] hover:bg-white cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} /> Edit
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(reg)}
                      title="Delete (Admin Only)"
                      className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-3">
                  <ModernCheckbox
                    ariaLabel="Select all rows"
                    checked={registrations.length > 0 && selectedIds.length === registrations.length}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th className="py-3 px-3">Reg ID / Applicant</th>
                <th className="py-3 px-3">Academic</th>
                <th className="py-3 px-3">Unit</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#64748B]">
                    Loading applicants
                  </td>
                </tr>
              ) : registrations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#64748B]">
                    No applicants match the current filters
                  </td>
                </tr>
              ) : (
                registrations.map((reg) => (
                  <tr key={reg.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-3">
                      <ModernCheckbox
                        ariaLabel={`Select ${reg.applicant_name}`}
                        checked={selectedIds.includes(reg.id)}
                        onChange={() => toggleOne(reg.id)}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#0F172A]">{reg.applicant_name}</div>
                      <div className="text-xs text-[#64748B] font-mono tabular-nums">
                        <span className="font-semibold text-[#C81E2B]">{reg.registration_id}</span> &middot;{' '}
                        {reg.univ_reg_no}
                      </div>
                      <div className="text-xs text-[#64748B]">{reg.email}</div>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <div className="font-semibold text-[#0F172A]">{reg.course}</div>
                      <div className="text-[#475569]">{reg.department}</div>
                      <div className="text-[#64748B]">{reg.year_of_study}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-medium">
                        {reg.unit_number}
                      </span>
                    </td>
                    <td className="py-3 px-3 space-y-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          reg.status === 'Selected'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : reg.status === 'Rejected'
                            ? 'bg-red-50 text-red-800 border-red-200'
                            : 'bg-[#EEF2FF] text-[#0F1F5C] border-[#0F1F5C]/15'
                        }`}
                      >
                        {reg.status}
                      </span>
                      {reg.status === 'Selected' && reg.volunteer_id && !reg.credentials_email_sent && (
                        <div>
                          <button
                            type="button"
                            onClick={() => handleResendCredentials(reg)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md cursor-pointer hover:bg-amber-100"
                          >
                            <MailWarning className="w-3.5 h-3.5" strokeWidth={1.5} /> Resend email
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      {reg.status !== 'Selected' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleStatusChange(reg, 'Selected')}
                          title="Select Volunteer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer transition-colors duration-150"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Select
                        </button>
                      )}
                      {reg.status !== 'Rejected' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleStatusChange(reg, 'Rejected')}
                          title="Reject Applicant"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-medium cursor-pointer transition-colors duration-150"
                        >
                          <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} /> Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewReg(reg)}
                        title="View Details"
                        className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      >
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(reg)}
                        title="Edit"
                        className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(reg)}
                          title="Delete (Admin Only)"
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer transition-colors duration-150"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
          <div className="tabular-nums">
            Page <strong className="font-semibold text-[#0F172A]">{pagination.currentPage}</strong> of{' '}
            <strong className="font-semibold text-[#0F172A]">{pagination.totalPages}</strong> (
            {pagination.totalCount} total)
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.currentPage <= 1}
              onClick={() => updateFilter('page', pagination.currentPage - 1)}
              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 font-semibold text-[#0F172A] cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.currentPage >= pagination.totalPages}
              onClick={() => updateFilter('page', pagination.currentPage + 1)}
              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 font-semibold text-[#0F172A] cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* View Modal */}
      {viewReg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">{viewReg.applicant_name}</h2>
                <div className="text-xs font-mono text-[#64748B]">
                  {viewReg.registration_id} &middot; {viewReg.unit_number}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewReg(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><strong>Univ Reg No:</strong> {viewReg.univ_reg_no}</div>
              <div><strong>Email:</strong> {viewReg.email}</div>
              <div><strong>Mobile:</strong> {viewReg.contact_number}</div>
              <div><strong>Alt Mobile:</strong> {viewReg.alt_contact_number || 'N/A'}</div>
              <div><strong>Gender:</strong> {viewReg.gender}</div>
              <div>
                <strong>DOB &amp; Age:</strong> {formatDobForInput(viewReg.dob) || 'N/A'}{' '}
                {viewReg.age ? `(${viewReg.age} yrs)` : ''}
              </div>
              <div><strong>Blood Group:</strong> {viewReg.blood_group}</div>
              <div><strong>Aadhaar (Masked):</strong> {viewReg.aadhaar_masked}</div>
              <div><strong>Native State:</strong> {viewReg.native_state}</div>
              <div><strong>Department:</strong> {viewReg.department}</div>
              <div><strong>Course &amp; Year:</strong> {viewReg.course} ({viewReg.year_of_study})</div>
              <div><strong>Previous NSS:</strong> {viewReg.is_previous_volunteer}</div>
              <div><strong>Leadership Interest:</strong> {viewReg.interested_in_leadership}</div>
              <div><strong>Interested in Media:</strong> {viewReg.interested_in_media || 'No'}</div>
              <div className="sm:col-span-2">
                <strong>Languages Spoken:</strong>{' '}
                {parseListValue(viewReg.languages_spoken).join(', ') || 'None'}
              </div>
              {viewReg.interested_in_media === 'Yes' && (
                <div className="sm:col-span-2">
                  <strong>Media Roles:</strong>{' '}
                  {parseListValue(viewReg.media_roles).join(', ') || 'None specified'}
                </div>
              )}
              <div className="sm:col-span-2"><strong>Present Address:</strong> {viewReg.present_address}</div>
              <div className="sm:col-span-2"><strong>Permanent Address:</strong> {viewReg.permanent_address}</div>
              <div className="sm:col-span-2"><strong>Extra Skills:</strong> {viewReg.extra_curricular_skills || 'None'}</div>
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200">
              <a
                href={`/api/applicants/${viewReg.id}/pdf`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF Receipt
              </a>
              {viewReg.has_certificate && (
                <a
                  href={`/api/applicants/${viewReg.id}/certificate`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1F5C] text-white text-xs font-bold"
                >
                  View Previous NSS Certificate
                </a>
              )}
              {viewReg.volunteer_id && (
                <button
                  type="button"
                  onClick={() => handleResendCredentials(viewReg)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Reissue &amp; Email Credentials
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Full Registration Modal */}
      {formModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18)] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  {formModal.mode === 'create'
                    ? 'Add New Applicant'
                    : `Edit Applicant ${formModal.reg.registration_id}`}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {formModal.mode === 'create'
                    ? 'Create a volunteer application with all registration details.'
                    : 'Update any registration detail (auto-syncs unit and volunteer profile).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <AlertBanner type="error">{modalError}</AlertBanner>
            )}

            <form onSubmit={handleApplicantFormSubmit} className="space-y-6 text-sm">
              {/* Personal & Contact */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0] pb-2">
                  Personal &amp; Contact Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="modal_applicant_name" required>Full Name</FieldLabel>
                    <input
                      id="modal_applicant_name"
                      name="applicant_name"
                      value={applicantForm.applicant_name}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_univ_reg_no" required>Univ Reg / App No</FieldLabel>
                    <input
                      id="modal_univ_reg_no"
                      name="univ_reg_no"
                      value={applicantForm.univ_reg_no}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 uppercase font-mono"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_email" required>Email</FieldLabel>
                    <input
                      id="modal_email"
                      type="email"
                      name="email"
                      value={applicantForm.email}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_contact" required>Mobile Number</FieldLabel>
                    <input
                      id="modal_contact"
                      name="contact_number"
                      maxLength={10}
                      value={applicantForm.contact_number}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 font-mono tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_alt_contact" hint="Optional">Alternate Mobile</FieldLabel>
                    <input
                      id="modal_alt_contact"
                      name="alt_contact_number"
                      maxLength={10}
                      value={applicantForm.alt_contact_number}
                      onChange={handleApplicantFieldChange}
                      placeholder="10 digits"
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_dob" required>Date of Birth</FieldLabel>
                    <input
                      id="modal_dob"
                      type="date"
                      name="dob"
                      value={applicantForm.dob}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_age" required hint="Years">Age</FieldLabel>
                    <input
                      id="modal_age"
                      type="number"
                      name="age"
                      min={15}
                      max={60}
                      value={applicantForm.age}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 tabular-nums"
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_blood_group" required>Blood Group</FieldLabel>
                    <ModernSelect
                      id="modal_blood_group"
                      name="blood_group"
                      value={applicantForm.blood_group}
                      onChange={handleApplicantFieldChange}
                      placeholder="Select blood group"
                      options={constants?.BLOOD_GROUPS || []}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <FieldLabel htmlFor="modal_gender" required>Gender</FieldLabel>
                    <ChoiceGroup
                      id="modal_gender"
                      name="gender"
                      value={applicantForm.gender}
                      onChange={handleApplicantFieldChange}
                      options={['Male', 'Female', 'Transgender']}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_aadhaar" required={formModal.mode === 'create'}>
                      {formModal.mode === 'create'
                        ? 'Aadhaar Number (12 digits)'
                        : `Replace Aadhaar (${formModal.reg.aadhaar_masked})`}
                    </FieldLabel>
                    <input
                      id="modal_aadhaar"
                      name="aadhaar_number"
                      maxLength={12}
                      value={applicantForm.aadhaar_number}
                      onChange={handleApplicantFieldChange}
                      placeholder={
                        formModal.mode === 'create'
                          ? '12 numeric digits'
                          : 'Leave blank to keep existing'
                      }
                      required={formModal.mode === 'create'}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 font-mono tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <FieldLabel htmlFor="modal_native_state" required>Native State / UT</FieldLabel>
                    <ModernSelect
                      id="modal_native_state"
                      name="native_state"
                      value={applicantForm.native_state}
                      onChange={handleApplicantFieldChange}
                      placeholder="Select native state / UT"
                      options={constants?.NATIVE_STATES || []}
                      searchable
                    />
                  </div>
                </div>
              </div>

              {/* Academic & Unit */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0] pb-2">
                  Academic &amp; Unit Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="modal_dept" required>Department / Centre</FieldLabel>
                    <ModernSelect
                      id="modal_dept"
                      name="department"
                      value={applicantForm.department}
                      onChange={handleApplicantFieldChange}
                      placeholder="Search & select department"
                      groups={isAdmin ? Object.entries(constants?.DEPARTMENT_UNIT_MAP || {}) : null}
                      options={
                        isAdmin ? [] : constants?.DEPARTMENT_UNIT_MAP?.[user?.unit_number] || []
                      }
                      searchable
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_unit" required hint="Auto-mapped">Mapped NSS Unit</FieldLabel>
                    <input
                      id="modal_unit"
                      readOnly
                      value={applicantForm.unit_number}
                      placeholder="Auto-mapped from department"
                      className="w-full rounded-lg border border-[#0F1F5C]/30 bg-[#EEF2FF] px-3.5 py-2.5 font-mono font-semibold text-[#0F1F5C] cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_course" required>Course / Programme</FieldLabel>
                    <ModernSelect
                      id="modal_course"
                      name="course"
                      value={applicantForm.course}
                      onChange={handleApplicantFieldChange}
                      placeholder="Select course"
                      options={constants?.COURSES || []}
                      searchable
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_year" required>Year of Study</FieldLabel>
                    <ModernSelect
                      id="modal_year"
                      name="year_of_study"
                      value={applicantForm.year_of_study}
                      onChange={handleApplicantFieldChange}
                      placeholder="Select year"
                      options={constants?.YEAR_OF_STUDY || []}
                    />
                  </div>
                </div>
              </div>

              {/* Addresses */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0] pb-2">
                  Address Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="modal_present_addr" required>Present Address</FieldLabel>
                    <textarea
                      id="modal_present_addr"
                      name="present_address"
                      rows={2}
                      value={applicantForm.present_address}
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5"
                      required
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label htmlFor="modal_perm_addr" className="block text-[13px] font-semibold text-[#0F172A] leading-snug">
                        Permanent Address <span className="text-[#C81E2B]">*</span>
                      </label>
                      <ModernCheckbox
                        name="is_same_address"
                        variant="switch"
                        checked={applicantForm.is_same_address}
                        onChange={handleApplicantFieldChange}
                        label="Same as Present"
                      />
                    </div>
                    <textarea
                      id="modal_perm_addr"
                      name="permanent_address"
                      rows={2}
                      disabled={applicantForm.is_same_address}
                      value={
                        applicantForm.is_same_address
                          ? applicantForm.present_address
                          : applicantForm.permanent_address
                      }
                      onChange={handleApplicantFieldChange}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 disabled:bg-slate-100 disabled:cursor-not-allowed"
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
                        onClick={() => toggleFormArrayItem('languages_spoken', lang)}
                        className={`flex items-center gap-2 text-xs px-2.5 py-2 rounded-lg border cursor-pointer transition-colors text-left ${
                          checked
                            ? 'bg-[#EEF2FF] border-[#0F1F5C] text-[#0F1F5C] font-semibold'
                            : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#94A3B8]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                            checked ? 'bg-[#0F1F5C] border-[#0F1F5C] text-white' : 'bg-white border-[#CBD5E1]'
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] border-b border-[#E2E8F0] pb-2">
                  NSS Background, Media &amp; Skills
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <FieldLabel htmlFor="modal_prev_vol" required>Previous NSS Volunteer?</FieldLabel>
                    <ChoiceGroup
                      id="modal_prev_vol"
                      name="is_previous_volunteer"
                      value={applicantForm.is_previous_volunteer}
                      onChange={handleApplicantFieldChange}
                      layout="grid-2"
                      options={['No', 'Yes']}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_media" required>Interested in Media?</FieldLabel>
                    <ChoiceGroup
                      id="modal_media"
                      name="interested_in_media"
                      value={applicantForm.interested_in_media}
                      onChange={handleApplicantFieldChange}
                      layout="grid-2"
                      options={['No', 'Yes']}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="modal_leader" required>Interested in Leadership?</FieldLabel>
                    <ChoiceGroup
                      id="modal_leader"
                      name="interested_in_leadership"
                      value={applicantForm.interested_in_leadership}
                      onChange={handleApplicantFieldChange}
                      layout="grid-2"
                      options={['No', 'Yes']}
                    />
                  </div>
                </div>

                {applicantForm.is_previous_volunteer === 'Yes' && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5 text-[#0F1F5C]" strokeWidth={1.5} />
                        {formModal.mode === 'create'
                          ? 'Upload Previous NSS Certificate * (PDF/JPG/PNG, <= 150 KB)'
                          : 'Upload Replacement Certificate (Optional, <= 150 KB)'}
                      </span>
                      {formModal.mode === 'edit' && formModal.reg.has_certificate && (
                        <a
                          href={`/api/applicants/${formModal.reg.id}/certificate`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#0F1F5C] hover:underline"
                        >
                          View Current Certificate
                        </a>
                      )}
                    </div>
                    <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-dashed border-[#0F1F5C]/45 bg-white text-xs text-[#0F1F5C] font-medium cursor-pointer hover:bg-[#EEF2FF]/40">
                      <Upload className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">
                        {certificateFile
                          ? `${certificateFile.name} (${(certificateFile.size / 1024).toFixed(1)} KB)`
                          : 'Choose certificate file (PDF, JPG, PNG · max 150 KB)'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={handleCertFileChange}
                        className="hidden"
                      />
                    </label>
                    {certFileError && <p className="text-xs text-[#C81E2B] font-semibold">{certFileError}</p>}
                  </div>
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
                            onClick={() => toggleFormArrayItem('media_roles', role)}
                            className={`flex items-center gap-2 text-xs px-2.5 py-2 rounded-lg border cursor-pointer transition-colors text-left ${
                              checked
                                ? 'bg-[#EEF2FF] border-[#0F1F5C] text-[#0F1F5C] font-semibold'
                                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-white'
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                                checked ? 'bg-[#0F1F5C] border-[#0F1F5C] text-white' : 'bg-white border-[#CBD5E1]'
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

                <div>
                  <FieldLabel htmlFor="modal_skills" hint="Optional">Extra Curricular Skills / Hobbies</FieldLabel>
                  <textarea
                    id="modal_skills"
                    name="extra_curricular_skills"
                    rows={2}
                    value={applicantForm.extra_curricular_skills}
                    onChange={handleApplicantFieldChange}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm || Boolean(certFileError)}
                  className="px-5 py-2 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingForm
                    ? 'Saving...'
                    : formModal.mode === 'create'
                    ? 'Create Applicant'
                    : 'Save All Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
