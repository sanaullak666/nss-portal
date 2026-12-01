import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Lock,
  MailWarning,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  X,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';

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
  const [editReg, setEditReg] = useState(null);
  const [editForm, setEditForm] = useState({});

  const loadMeta = useCallback(async () => {
    try {
      const [cRes, sRes] = await Promise.all([api.get('/constants'), api.get('/portal-settings')]);
      setConstants(cRes.data?.constants || null);
      setAcceptingRegistrations(Boolean(sRes.data?.acceptingRegistrations));
    } catch (e) {}
  }, []);

  const loadApplicants = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) params[k] = v;
      });
      const res = await api.get('/applicants', { params });
      setRegistrations(res.data?.registrations || []);
      setStats(res.data?.selectionStats || { totalSelected: 0, totalRejected: 0, totalActive: 0 });
      setPagination(res.data?.pagination || { currentPage: 1, totalPages: 1, totalCount: 0 });
      setSelectedIds([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load applicants.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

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

  const openEditModal = (reg) => {
    setEditReg(reg);
    setEditForm({
      applicant_name: reg.applicant_name || '',
      univ_reg_no: reg.univ_reg_no || '',
      email: reg.email || '',
      contact_number: reg.contact_number || '',
      alt_contact_number: reg.alt_contact_number || '',
      department: reg.department || '',
      course: reg.course || '',
      year_of_study: reg.year_of_study || '',
      gender: reg.gender || '',
      blood_group: reg.blood_group || '',
      native_state: reg.native_state || '',
      present_address: reg.present_address || '',
      permanent_address: reg.permanent_address || '',
      interested_in_media: reg.interested_in_media || 'No',
      interested_in_leadership: reg.interested_in_leadership || 'No',
      extra_curricular_skills: reg.extra_curricular_skills || '',
      aadhaar_number: ''
    });
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.put(`/applicants/${editReg.id}`, editForm);
      setNotice(`Updated ${editReg.registration_id} successfully.`);
      setEditReg(null);
      await loadApplicants();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save changes.');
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
      {/* Header + Portal Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F1F5C]">
            Applicants &amp; Volunteer Selection
          </h1>
          <p className="text-sm text-slate-600">
            {isAdmin
              ? 'Manage registrations across all NSS units'
              : `Scoped strictly to ${user?.unit_number} applicants`}
          </p>
        </div>

        <button
          type="button"
          onClick={togglePortalStatus}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm cursor-pointer transition ${
            acceptingRegistrations
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
        >
          {acceptingRegistrations ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          Registration Portal: {acceptingRegistrations ? 'OPEN' : 'CLOSED'} (Click to Toggle)
        </button>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-sky-700">Active / Under Review</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalActive}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-emerald-700">Selected Volunteers</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalSelected}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-red-700">Rejected</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalRejected}</div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filters & Exports */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search name, reg no, ID, email..."
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <select
            value={filters.statusFilter}
            onChange={(e) => updateFilter('statusFilter', e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active (Under Review)</option>
            <option value="Selected">Selected</option>
            <option value="Rejected">Rejected</option>
          </select>

          {isAdmin && (
            <select
              value={filters.unit}
              onChange={(e) => updateFilter('unit', e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">All NSS Units</option>
              {constants?.UNITS?.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}

          <select
            value={filters.department}
            onChange={(e) => updateFilter('department', e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Departments</option>
            {constants?.DEPARTMENTS?.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={filters.course}
            onChange={(e) => updateFilter('course', e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Courses</option>
            {constants?.COURSES?.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.year_of_study}
            onChange={(e) => updateFilter('year_of_study', e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Years</option>
            {constants?.YEAR_OF_STUDY?.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={filters.gender}
            onChange={(e) => updateFilter('gender', e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Transgender">Transgender</option>
          </select>

          <div className="flex gap-2">
            <select
              value={filters.interested_in_media}
              onChange={(e) => updateFilter('interested_in_media', e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-2.5 py-2 text-sm bg-white"
            >
              <option value="">Media: All</option>
              <option value="Yes">Media: Yes</option>
              <option value="No">Media: No</option>
            </select>
            <select
              value={filters.interested_in_leadership}
              onChange={(e) => updateFilter('interested_in_leadership', e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-2.5 py-2 text-sm bg-white"
            >
              <option value="">Leader: All</option>
              <option value="Yes">Leader: Yes</option>
              <option value="No">Leader: No</option>
            </select>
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

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 px-3">
                  <input
                    type="checkbox"
                    checked={registrations.length > 0 && selectedIds.length === registrations.length}
                    onChange={toggleAllVisible}
                  />
                </th>
                <th className="py-3 px-3 font-bold">Reg ID / Applicant</th>
                <th className="py-3 px-3 font-bold">Academic</th>
                <th className="py-3 px-3 font-bold">Unit</th>
                <th className="py-3 px-3 font-bold">Status</th>
                <th className="py-3 px-3 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading applicants...
                  </td>
                </tr>
              ) : registrations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No applicants match the current filters.
                  </td>
                </tr>
              ) : (
                registrations.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(reg.id)}
                        onChange={() => toggleOne(reg.id)}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#0F1F5C]">{reg.applicant_name}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-semibold text-red-700">{reg.registration_id}</span> &bull;{' '}
                        {reg.univ_reg_no}
                      </div>
                      <div className="text-xs text-slate-500">{reg.email}</div>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <div className="font-semibold text-slate-800">{reg.course}</div>
                      <div className="text-slate-500">{reg.department}</div>
                      <div className="text-slate-400">{reg.year_of_study}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#0F1F5C] text-xs font-bold">
                        {reg.unit_number}
                      </span>
                    </td>
                    <td className="py-3 px-3 space-y-1">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          reg.status === 'Selected'
                            ? 'bg-emerald-100 text-emerald-800'
                            : reg.status === 'Rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {reg.status}
                      </span>
                      {reg.status === 'Selected' && reg.volunteer_id && !reg.credentials_email_sent && (
                        <div>
                          <button
                            type="button"
                            onClick={() => handleResendCredentials(reg)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded cursor-pointer hover:bg-amber-100"
                          >
                            <MailWarning className="w-3 h-3" /> Email failed, resend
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Select
                        </button>
                      )}
                      {reg.status !== 'Rejected' && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleStatusChange(reg, 'Rejected')}
                          title="Reject Applicant"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewReg(reg)}
                        title="View Details"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(reg)}
                        title="Edit"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDelete(reg)}
                          title="Delete (Admin Only)"
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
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
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <div>
            Showing page <strong>{pagination.currentPage}</strong> of{' '}
            <strong>{pagination.totalPages}</strong> ({pagination.totalCount} total)
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.currentPage <= 1}
              onClick={() => updateFilter('page', pagination.currentPage - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 font-semibold cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.currentPage >= pagination.totalPages}
              onClick={() => updateFilter('page', pagination.currentPage + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 font-semibold cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* View Modal */}
      {viewReg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F1F5C]">{viewReg.applicant_name}</h2>
                <div className="text-xs text-slate-500">
                  {viewReg.registration_id} &bull; {viewReg.unit_number}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewReg(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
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
              <div><strong>Blood Group:</strong> {viewReg.blood_group}</div>
              <div><strong>Aadhaar (Masked):</strong> {viewReg.aadhaar_masked}</div>
              <div><strong>Native State:</strong> {viewReg.native_state}</div>
              <div><strong>Department:</strong> {viewReg.department}</div>
              <div><strong>Course &amp; Year:</strong> {viewReg.course} ({viewReg.year_of_study})</div>
              <div><strong>Previous NSS:</strong> {viewReg.is_previous_volunteer}</div>
              <div><strong>Leadership Interest:</strong> {viewReg.interested_in_leadership}</div>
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

      {/* Edit Modal */}
      {editReg && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h2 className="text-lg font-extrabold text-[#0F1F5C]">
                Edit {editReg.registration_id}
              </h2>
              <button
                type="button"
                onClick={() => setEditReg(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-bold mb-1">Full Name</label>
                <input
                  value={editForm.applicant_name}
                  onChange={(e) => setEditForm({ ...editForm, applicant_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Univ Reg No</label>
                <input
                  value={editForm.univ_reg_no}
                  onChange={(e) => setEditForm({ ...editForm, univ_reg_no: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Contact Mobile</label>
                <input
                  value={editForm.contact_number}
                  onChange={(e) => setEditForm({ ...editForm, contact_number: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Department</label>
                <select
                  value={editForm.department}
                  onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  {(isAdmin
                    ? constants?.DEPARTMENTS
                    : constants?.DEPARTMENT_UNIT_MAP?.[user?.unit_number] || []
                  )?.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Course</label>
                <select
                  value={editForm.course}
                  onChange={(e) => setEditForm({ ...editForm, course: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  {constants?.COURSES?.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">
                  Replace Aadhaar (Masked: {editReg.aadhaar_masked}, leave blank to keep)
                </label>
                <input
                  value={editForm.aadhaar_number}
                  maxLength={12}
                  placeholder="Optional 12-digit replacement"
                  onChange={(e) => setEditForm({ ...editForm, aadhaar_number: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditReg(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0F1F5C] text-white text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
