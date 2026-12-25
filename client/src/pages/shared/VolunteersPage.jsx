import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  KeyRound,
  MailCheck,
  Plus,
  Power,
  Search,
  Trash2,
  Users
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ApplicantFormModal, {
  EMPTY_APPLICANT_FORM,
  buildApplicantFormFromReg,
  calculateAgeFromDob,
  formatRegistrationDob,
  parseRegistrationListValue,
  resolveUnitForDept
} from '../../components/ui/ApplicantFormModal';
import ApplicantProfileDrawer from '../../components/ui/ApplicantProfileDrawer';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import ModernSelect from '../../components/ui/ModernSelect';
import NoSearchResults from '../../components/ui/NoSearchResults';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';
import { Button } from '@/components/ui/button';

export default function VolunteersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [constants, setConstants] = useState(null);
  const [volunteers, setVolunteers] = useState([]);
  const [availableBatches, setAvailableBatches] = useState([]);
  const [attendanceByRegCode, setAttendanceByRegCode] = useState({});
  const [totalSelectedCount, setTotalSelectedCount] = useState(0);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalCount: 0 });
  const [filters, setFilters] = useState({
    search: '',
    batch: '',
    unit: '',
    department: '',
    course: '',
    year_of_study: '',
    page: 1
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewReg, setViewReg] = useState(null);
  const [reissuing, setReissuing] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [formModal, setFormModal] = useState(null); // null | { mode: 'create' } | { mode: 'edit', reg }
  const [applicantForm, setApplicantForm] = useState(EMPTY_APPLICANT_FORM);
  const [certificateFile, setCertificateFile] = useState(null);
  const [certFileError, setCertFileError] = useState('');
  const [modalError, setModalError] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  const loadMeta = useCallback(async ({ silent = false } = {}) => {
    try {
      const cRes = await api.get('/constants', { background: silent });
      setConstants(cRes.data?.constants || null);
    } catch (e) {}
  }, []);

  const loadVolunteers = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const params = { statusFilter: 'Selected', limit: 20 };
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== '' && v !== null && v !== undefined) params[k] = v;
        });

        const [appRes, repRes] = await Promise.all([
          api.get('/applicants', { params, background: silent }),
          api
            .get('/dashboard/attendance-report', {
              params: !isAdmin ? {} : filters.unit ? { unit: filters.unit } : {},
              background: silent
            })
            .catch(() => null)
        ]);

        const list = appRes.data?.registrations || [];
        setVolunteers(list);
        setTotalSelectedCount(appRes.data?.selectionStats?.totalSelected || 0);
        setPagination(appRes.data?.pagination || { currentPage: 1, totalPages: 1, totalCount: 0 });

        const serverBatches = Array.isArray(appRes.data?.batches) ? appRes.data.batches : [];
        setAvailableBatches(serverBatches);

        if (repRes?.data?.volunteerReports) {
          const map = {};
          repRes.data.volunteerReports.forEach((vr) => {
            if (vr.reg_code) map[vr.reg_code] = vr;
          });
          setAttendanceByRegCode(map);
        }
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load volunteers.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [filters, isAdmin]
  );

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadVolunteers();
    }, filters.search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadVolunteers, filters.search]);

  useAutoRefresh(() => loadVolunteers({ silent: true }), {
    enabled: !viewReg && !confirmState && !formModal
  });

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? value : 1
    }));
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      batch: '',
      unit: '',
      department: '',
      course: '',
      year_of_study: '',
      page: 1
    });
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.batch ||
      filters.unit ||
      filters.department ||
      filters.course ||
      filters.year_of_study
  );

  const openDetails = async (reg) => {
    try {
      const res = await api.get(`/applicants/${reg.id}`);
      if (res.data?.registration) {
        setViewReg(res.data.registration);
        return;
      }
    } catch (e) {}
    setViewReg(reg);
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

  const openEditModal = async (reg) => {
    setModalError('');
    setCertFileError('');
    setCertificateFile(null);
    let fullReg = reg;
    try {
      const res = await api.get(`/applicants/${reg.id}`);
      if (res.data?.registration) fullReg = res.data.registration;
    } catch (e) {}
    setApplicantForm(buildApplicantFormFromReg(fullReg, constants?.DEPARTMENT_UNIT_MAP));
    setFormModal({ mode: 'edit', reg: fullReg });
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

  const handleVolunteerFormSubmit = async (e) => {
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
        fd.append('autoSelect', '1');
        const res = await api.post('/applicants', fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        const regId = res.data?.registration?.registration_id || '';
        const msg =
          res.data?.emailSent === false
            ? `Added volunteer ${regId}, but email delivery failed (${res.data?.emailError}). Use Credentials to resend.`
            : `Added volunteer ${regId} and emailed login credentials.`;
        setNotice(msg);
        if (res.data?.emailSent === false) {
          notify.warning(msg);
        } else {
          notify.success(msg);
        }
      } else {
        await api.put(`/applicants/${formModal.reg.id}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        const msg = `Updated volunteer ${formModal.reg.registration_id} successfully.`;
        setNotice(msg);
        notify.success(msg);
      }

      setFormModal(null);
      await loadVolunteers();
    } catch (err) {
      setModalError(err.response?.data?.error || 'Failed to save volunteer details.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleResendCredentials = (reg) => {
    setConfirmState({
      title: 'Re-issue Temporary Login Credentials?',
      description: `Generate a fresh temporary password and email it to ${reg.applicant_name} (${reg.email}). They will be required to change it on sign in.`,
      variant: 'primary',
      confirmLabel: 'Send Temporary Password',
      details: (
        <div className="text-[13px] font-medium space-y-1">
          <div>
            UID: <span className="font-mono text-[#991B1B]">{reg.registration_id}</span>
          </div>
          <div>Unit: {reg.unit_number} · Batch: {reg.batch || '—'}</div>
        </div>
      ),
      action: async () => {
        setConfirmBusy(true);
        setReissuing(true);
        try {
          const res = await api.post(`/applicants/${reg.id}/resend-credentials`);
          const msg = res.data?.message || 'Credentials email sent.';
          setNotice(msg);
          notify.success(msg);
          setConfirmState(null);
          await loadVolunteers({ silent: true });
        } catch (err) {
          const msg = err.response?.data?.error || 'Failed to resend credentials.';
          setError(msg);
          notify.error(msg);
        } finally {
          setConfirmBusy(false);
          setReissuing(false);
        }
      }
    });
  };

  const isVolunteerLoginDisabled = (v) =>
    (v?.volunteer_user_status || v?.volunteer_status) === 'inactive';

  const handleToggleAccountStatus = (reg) => {
    const disabledNow = isVolunteerLoginDisabled(reg);
    const nextStatus = disabledNow ? 'active' : 'inactive';

    setConfirmState({
      variant: disabledNow ? 'primary' : 'warning',
      title: disabledNow ? 'Enable Volunteer Portal Login?' : 'Disable Volunteer Portal Login?',
      description: disabledNow
        ? 'Restoring login access allows this volunteer to sign back into the portal immediately.'
        : 'Disabling login immediately blocks this volunteer from signing in or using active sessions. Their attendance, hours, OD, and certificate records are preserved.',
      confirmLabel: disabledNow ? 'Enable Login' : 'Disable Login',
      details: (
        <div className="text-[13px] font-medium space-y-1">
          <div>
            <strong className="text-[#172033]">{reg.applicant_name}</strong> ({reg.unit_number})
          </div>
          <div>
            UID: <span className="font-mono text-[#991B1B]">{reg.registration_id}</span> &middot;{' '}
            {reg.email}
          </div>
        </div>
      ),
      action: async () => {
        setError('');
        setNotice('');
        setConfirmBusy(true);
        try {
          const res = await api.patch(`/applicants/${reg.id}/account-status`, {
            status: nextStatus
          });
          const msg =
            res.data?.message ||
            `${disabledNow ? 'Enabled' : 'Disabled'} login for ${reg.registration_id}.`;
          setNotice(msg);
          notify.success(msg);
          setConfirmState(null);
          await loadVolunteers({ silent: true });
        } catch (err) {
          const msg = err.response?.data?.error || 'Failed to update volunteer login status.';
          setError(msg);
          notify.error(msg);
        } finally {
          setConfirmBusy(false);
        }
      }
    });
  };

  const handleDeleteVolunteer = (reg) => {
    setConfirmState({
      variant: 'danger',
      title: 'Permanently Delete Volunteer Account?',
      description:
        'This permanently deletes the volunteer registration, portal login, sign-ups, attendance, OD applications, and certificates for this record. This cannot be undone.',
      confirmLabel: 'Delete Permanently',
      details: (
        <div className="text-[13px] font-medium space-y-1">
          <div>
            <strong className="text-[#172033]">{reg.applicant_name}</strong> ({reg.unit_number})
          </div>
          <div>
            UID: <span className="font-mono text-[#991B1B]">{reg.registration_id}</span> &middot;{' '}
            {reg.email}
          </div>
        </div>
      ),
      action: async () => {
        setError('');
        setNotice('');
        setConfirmBusy(true);
        try {
          await api.delete(`/applicants/${reg.id}`);
          const msg = `Deleted volunteer ${reg.registration_id} (${reg.applicant_name}).`;
          setNotice(msg);
          notify.success(msg);
          setConfirmState(null);
          await loadVolunteers();
        } catch (err) {
          const msg = err.response?.data?.error || 'Failed to delete volunteer.';
          setError(msg);
          notify.error(msg);
        } finally {
          setConfirmBusy(false);
        }
      }
    });
  };

  const unitParam = !isAdmin ? user?.unit_number : filters.unit;
  const exportSelectedUrl = `/api/applicants/export/excel?type=selected${
    unitParam ? `&unit=${encodeURIComponent(unitParam)}` : ''
  }`;
  const exportHoursUrl = `/api/dashboard/export-hours${
    unitParam ? `?unit=${encodeURIComponent(unitParam)}` : ''
  }`;

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: isAdmin ? 'Scope: All NSS Units' : `Scope: ${user?.unit_number}` },
          { label: 'Approved & Active Volunteers', tone: 'success', dot: true }
        ]}
        title={isAdmin ? 'Selected NSS Volunteers' : `${user?.unit_number} Volunteers`}
        subtitle="Create, edit, disable login, reset credentials, or manage approved NSS volunteers across enrollment batches."
        actions={
          <>
            <Button type="button" variant="primary" size="sm" onClick={openCreateModal}>
              <Plus className="w-4 h-4" /> Add Volunteer
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={exportSelectedUrl}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Roster Excel
              </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={exportHoursUrl}>
                <Download className="w-4 h-4 text-[#0F1F5C]" /> Export Hours &amp; %
              </a>
            </Button>
          </>
        }
      />

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard
          label="Total Approved Volunteers"
          value={totalSelectedCount}
          subtext="Active selected portal roster"
          icon={Users}
          tone="emerald"
        />
        <StatCard
          label="Matching Roster Results"
          value={pagination.totalCount}
          subtext={hasActiveFilters ? 'Filtered volunteer count' : 'Across all units & batches'}
          icon={CheckCircle2}
          tone="navy"
        />
      </div>

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Filters */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.6}
            />
            <input
              type="text"
              placeholder="Search name, UID, email, reg no"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="w-full h-[46px] sm:h-[42px] rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B] pl-9 pr-3 text-[16px] sm:text-[15px] text-[#172033] placeholder-[#64748B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={filters.batch}
            onChange={(e) => updateFilter('batch', e.target.value)}
            options={[
              { value: '', label: 'All Batches' },
              ...availableBatches.map((b) => ({ value: b, label: `Batch ${b}` }))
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
        </div>
      </div>

      {/* Volunteer Roster */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={6} />
          </div>
        ) : volunteers.length === 0 ? (
          hasActiveFilters ? (
            <NoSearchResults
              title="No Volunteers Match Filters"
              description="Try clearing or adjusting your batch, unit, or search filter."
              onReset={resetFilters}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No Selected Volunteers Yet"
              description="Approved applicants and approved 2026–2028 UID claims will appear here."
            />
          )
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#ECEEEB]">
              {volunteers.map((v) => {
                const att = attendanceByRegCode[v.registration_id];
                const loginDisabled = isVolunteerLoginDisabled(v);
                return (
                  <div key={v.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-[#172033] truncate">
                          {v.applicant_name}
                        </div>
                        <div className="text-[13px] font-medium tabular-nums mt-0.5">
                          <span className="font-mono text-[#991B1B]">{v.registration_id}</span>
                          {' · '}
                          <span className="text-[#0F1F5C]">{v.unit_number}</span>
                        </div>
                        <div className="text-[13px] text-[#475569] mt-0.5">
                          {v.course} · {v.department} ({v.year_of_study})
                        </div>
                        <div className="text-[13px] text-[#64748B] truncate">{v.email}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] tabular-nums">
                          {v.batch || '—'}
                        </span>
                        {loginDisabled && (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[12px] font-medium bg-red-50 text-[#DC2626] border border-red-200">
                            Login Disabled
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#475569] bg-[#F8FAFC] rounded-xl px-3 py-2 border border-[#E2E8F0] tabular-nums">
                      <span>
                        Attendance:{' '}
                        <strong className="text-[#172033]">
                          {att?.hasAttendanceData ? `${att.attendancePercentage}%` : '—'}
                        </strong>
                      </span>
                      <span>
                        Hours:{' '}
                        <strong className="text-[#172033]">
                          {parseFloat(v.volunteer_total_hours || 0)}h
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openDetails(v)}
                        className="gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal(v)}
                        className="gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleResendCredentials(v)}
                        className="gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Password
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleToggleAccountStatus(v)}
                        className={`gap-1.5 ${
                          loginDisabled
                            ? 'text-[#15803D] border-emerald-200 hover:bg-emerald-50'
                            : 'text-[#D97706] border-amber-200 hover:bg-amber-50'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {loginDisabled ? 'Enable Login' : 'Disable Login'}
                      </Button>
                      {isAdmin && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDeleteVolunteer(v)}
                          className="col-span-2 gap-1.5 text-[#DC2626] border-red-200 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Volunteer
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[13px] font-medium text-[#475569]">
                    <th className="py-3 px-4">UID / Reg ID</th>
                    <th className="py-3 px-4">Volunteer</th>
                    <th className="py-3 px-4">Unit &amp; Dept</th>
                    <th className="py-3 px-4">Batch &amp; Access</th>
                    <th className="py-3 px-4">Attendance</th>
                    <th className="py-3 px-4">Hours</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB] text-[15px]">
                  {volunteers.map((v) => {
                    const att = attendanceByRegCode[v.registration_id];
                    const loginDisabled = isVolunteerLoginDisabled(v);
                    return (
                      <tr key={v.id} className="hover:bg-[#F8FAFC]/70">
                        <td className="py-3 px-4 font-mono text-[14px] font-semibold text-[#991B1B] whitespace-nowrap">
                          {v.registration_id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#172033]">{v.applicant_name}</div>
                          <div className="text-[13px] text-[#64748B]">{v.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#172033]">{v.unit_number}</div>
                          <div className="text-[13px] text-[#64748B]">
                            {v.department} ({v.course})
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] tabular-nums">
                              {v.batch || '—'}
                            </span>
                            {loginDisabled ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-red-50 text-[#DC2626] border border-red-200">
                                Login Disabled
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-emerald-50 text-[#15803D] border border-emerald-200">
                                Login Active
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          {att?.hasAttendanceData ? (
                            <div>
                              <span className="font-semibold text-[#172033]">
                                {att.attendancePercentage}%
                              </span>
                              <span className="text-[12px] text-[#64748B] ml-1.5">
                                ({att.attendedEvents}/{att.totalEvents})
                              </span>
                            </div>
                          ) : (
                            <span className="text-[13px] text-[#94A3B8]">No data</span>
                          )}
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap text-[#172033]">
                          {parseFloat(v.volunteer_total_hours || 0)}h
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openDetails(v)}
                              className="gap-1"
                              title="View profile"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditModal(v)}
                              className="gap-1"
                              title="Edit volunteer"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> Edit
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleResendCredentials(v)}
                              className="gap-1"
                              title="Send temporary login credentials"
                            >
                              <MailCheck className="w-3.5 h-3.5" /> Credentials
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleToggleAccountStatus(v)}
                              className={`gap-1 ${
                                loginDisabled
                                  ? 'text-[#15803D] border-emerald-200 hover:bg-emerald-50'
                                  : 'text-[#D97706] border-amber-200 hover:bg-amber-50'
                              }`}
                              title={disabledTooltip(loginDisabled)}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {loginDisabled ? 'Enable' : 'Disable'}
                            </Button>
                            {isAdmin && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleDeleteVolunteer(v)}
                                className="text-[#DC2626] border-red-200 hover:bg-red-50 px-2.5"
                                title="Delete volunteer permanently"
                                aria-label="Delete volunteer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[13px] font-medium text-[#475569]">
              <span className="tabular-nums">
                Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalCount} volunteers)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pagination.currentPage <= 1}
                  onClick={() => updateFilter('page', pagination.currentPage - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pagination.currentPage >= pagination.totalPages}
                  onClick={() => updateFilter('page', pagination.currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <ApplicantProfileDrawer
        open={Boolean(viewReg)}
        applicant={viewReg}
        onClose={() => setViewReg(null)}
        onReissueCredentials={handleResendCredentials}
        reissuing={reissuing}
        formatDob={formatRegistrationDob}
        parseList={parseRegistrationListValue}
      />

      <ApplicantFormModal
        formModal={formModal}
        onClose={() => setFormModal(null)}
        savingForm={savingForm}
        modalError={modalError}
        applicantForm={applicantForm}
        onFieldChange={handleApplicantFieldChange}
        onToggleArrayItem={toggleFormArrayItem}
        certificateFile={certificateFile}
        certFileError={certFileError}
        onCertFileChange={handleCertFileChange}
        onSubmit={handleVolunteerFormSubmit}
        constants={constants}
        isAdmin={isAdmin}
        userUnitNumber={user?.unit_number}
        entityLabel="Volunteer"
        createSubtitle="Create and activate an NSS volunteer account immediately with login credentials."
      />

      <ConfirmationModal
        open={Boolean(confirmState)}
        onClose={() => !confirmBusy && setConfirmState(null)}
        onConfirm={() => confirmState?.action?.()}
        loading={confirmBusy}
        variant={confirmState?.variant || 'primary'}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        details={confirmState?.details || null}
      />
    </div>
  );
}

function disabledTooltip(loginDisabled) {
  return loginDisabled
    ? 'Enable portal login for this volunteer'
    : 'Disable portal login for this volunteer';
}
