import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Edit3, Plus, RotateCcw, Search } from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import AlertBanner from '../ui/AlertBanner';
import ConfirmationModal from '../ui/ConfirmationModal';
import EmptyState from '../ui/EmptyState';
import FloatingInput from '../ui/FloatingInput';
import GlassModal from '../ui/GlassModal';
import ModernSelect from '../ui/ModernSelect';
import TableSkeleton from '../ui/TableSkeleton';
import { Button } from '@/components/ui/button';

function previewTapv(mAtt, mCond, sAtt, bonus) {
  const ma = Math.max(0, Number(mAtt) || 0);
  const mc = Math.max(0, Number(mCond) || 0);
  const sa = Math.max(0, Number(sAtt) || 0);
  const b = Math.max(0, Number(bonus) || 0);
  const tap = ma + sa;
  if (mc <= 0) {
    if (tap > 0) return Math.min(100, Math.round((100 + b) * 100) / 100);
    return b > 0 ? Math.min(100, Math.round(b * 100) / 100) : 0;
  }
  return Math.min(100, Math.round(((tap / mc) * 100 + b) * 100) / 100);
}

const INITIAL_ADD_FORM = {
  uid: '',
  name: '',
  unit_number: 'UNIT 1',
  department: '',
  customDepartment: '',
  useCustomDepartment: false,
  mandatory_attended: '0',
  mandatory_conducted: '15',
  special_attended: '0',
  bonus_pct: '0'
};

function getClaimStateBadge(row) {
  const state = row.claim_state || (row.claimed_at ? 'approved' : 'unclaimed');
  if (state === 'approved') {
    return {
      label: 'Approved',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    };
  }
  if (state === 'pending') {
    return {
      label: 'Pending Approval',
      classes: 'bg-amber-50 text-amber-800 border-amber-200'
    };
  }
  if (state === 'rejected') {
    return {
      label: 'Rejected',
      classes: 'bg-red-50 text-red-700 border-red-200'
    };
  }
  return {
    label: 'Unclaimed',
    classes: 'bg-slate-100 text-slate-700 border-slate-200'
  };
}

export default function LegacyUidAdminPanel({
  units = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'],
  departments = [],
  departmentUnitMap = null,
  onResetDone
}) {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, claimed: 0, pending: 0, approved: 0, unclaimed: 0 });
  const [filter, setFilter] = useState('all');
  const [unit, setUnit] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [approvingUid, setApprovingUid] = useState('');

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    mandatory_attended: '0',
    mandatory_conducted: '0',
    special_attended: '0',
    bonus_pct: '0'
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(INITIAL_ADD_FORM);
  const [savingAdd, setSavingAdd] = useState(false);
  const [addError, setAddError] = useState('');

  const loadLegacyList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/legacy-volunteers', {
        params: { filter, unit, q: search }
      });
      setRows(res.data?.volunteers || []);
      setSummary(res.data?.summary || { total: 0, claimed: 0, unclaimed: 0 });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load legacy 2026-2028 UID records.');
    } finally {
      setLoading(false);
    }
  }, [filter, unit, search]);

  useEffect(() => {
    loadLegacyList();
  }, [loadLegacyList]);

  const openAddModal = () => {
    setAddError('');
    setAddForm({
      ...INITIAL_ADD_FORM,
      unit_number: units[0] || 'UNIT 1',
      useCustomDepartment: departments.length === 0
    });
    setAddOpen(true);
  };

  const handleAddDepartmentChange = (deptValue) => {
    let mappedUnit = null;
    if (departmentUnitMap) {
      for (const [u, depts] of Object.entries(departmentUnitMap)) {
        if (depts.includes(deptValue)) {
          mappedUnit = u;
          break;
        }
      }
    }
    setAddForm((prev) => ({
      ...prev,
      department: deptValue,
      unit_number: mappedUnit || prev.unit_number
    }));
  };

  const handleCreateLegacyVolunteer = async (e) => {
    e.preventDefault();
    setAddError('');
    const chosenDept = addForm.useCustomDepartment
      ? addForm.customDepartment.trim()
      : addForm.department.trim();

    if (!addForm.uid.trim() || !addForm.name.trim() || !chosenDept) {
      setAddError('PU NSS UID, Full Name, and Department are required.');
      return;
    }

    setSavingAdd(true);
    try {
      const res = await api.post('/admin/legacy-volunteers', {
        uid: addForm.uid.trim().toUpperCase(),
        name: addForm.name.trim().toUpperCase(),
        unit_number: addForm.unit_number,
        department: chosenDept,
        mandatory_attended: Number(addForm.mandatory_attended),
        mandatory_conducted: Number(addForm.mandatory_conducted),
        special_attended: Number(addForm.special_attended),
        bonus_pct: Number(addForm.bonus_pct)
      });
      notify.success(res.data?.message || `Added ${addForm.uid.trim().toUpperCase()}`);
      setAddOpen(false);
      await loadLegacyList();
      if (onResetDone) await onResetDone();
    } catch (err) {
      setAddError(err.response?.data?.error || 'Failed to add 2026–2028 volunteer.');
    } finally {
      setSavingAdd(false);
    }
  };

  const openEditModal = (row) => {
    setEditTarget(row);
    setEditForm({
      mandatory_attended: String(row.mandatory_attended ?? 0),
      mandatory_conducted: String(row.mandatory_conducted ?? 0),
      special_attended: String(row.special_attended ?? 0),
      bonus_pct: String(row.bonus_pct ?? 0)
    });
  };

  const handleSaveAttendance = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await api.patch(
        `/admin/legacy-volunteers/${encodeURIComponent(editTarget.uid)}/attendance`,
        {
          mandatory_attended: Number(editForm.mandatory_attended),
          mandatory_conducted: Number(editForm.mandatory_conducted),
          special_attended: Number(editForm.special_attended),
          bonus_pct: Number(editForm.bonus_pct)
        }
      );
      notify.success(res.data?.message || `Updated attendance for ${editTarget.uid}`);
      setEditTarget(null);
      await loadLegacyList();
      if (onResetDone) await onResetDone();
    } catch (err) {
      notify.error(err.response?.data?.error || 'Failed to update legacy attendance.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleApproveClaim = async (row) => {
    setApprovingUid(row.uid);
    try {
      const res = await api.post(`/admin/legacy-volunteers/${encodeURIComponent(row.uid)}/approve`);
      notify.success(res.data?.message || `Approved ${row.uid} and emailed temporary password.`);
      await loadLegacyList();
      if (onResetDone) await onResetDone();
    } catch (err) {
      notify.error(err.response?.data?.error || 'Failed to approve legacy UID claim.');
    } finally {
      setApprovingUid('');
    }
  };

  const handleConfirmReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await api.post(`/admin/legacy-volunteers/${encodeURIComponent(resetTarget.uid)}/reset`);
      notify.success(res.data?.message || `Reset UID ${resetTarget.uid}`);
      setResetTarget(null);
      await loadLegacyList();
      if (onResetDone) await onResetDone();
    } catch (err) {
      notify.error(err.response?.data?.error || 'Failed to reset claimed UID.');
    } finally {
      setResetting(false);
    }
  };

  const modalTapvPreview = previewTapv(
    editForm.mandatory_attended,
    editForm.mandatory_conducted,
    editForm.special_attended,
    editForm.bonus_pct
  );

  const addTapvPreview = previewTapv(
    addForm.mandatory_attended,
    addForm.mandatory_conducted,
    addForm.special_attended,
    addForm.bonus_pct
  );

  return (
    <div className="space-y-4">
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-[#172033]">
              2026–2028 Legacy Volunteer UIDs
            </h2>
            <p className="text-[13px] font-medium text-[#64748B]">
              Track claimed vs unclaimed UIDs, add missed 2026–2028 volunteers, edit historical attendance, or reset a wrong claim.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
            <span className="px-3 py-1 rounded-full bg-slate-100 text-[#172033] border border-slate-200 tabular-nums">
              Total: {summary.total}
            </span>
            <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
              Pending: {summary.pending ?? 0}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
              Approved: {summary.approved ?? summary.claimed ?? 0}
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
              Unclaimed: {summary.unclaimed}
            </span>
            <Button type="button" variant="primary" size="sm" onClick={openAddModal} className="gap-1.5">
              <Plus className="w-4 h-4" /> Add 2026–2028 Volunteer
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search UID, name, dept, email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-[46px] sm:h-[42px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-[16px] sm:text-[15px] text-[#172033] placeholder-[#64748B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            options={[
              { value: '', label: 'All NSS Units' },
              ...units.map((u) => ({ value: u, label: u }))
            ]}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending' },
              { id: 'approved', label: 'Approved' },
              { id: 'unclaimed', label: 'Unclaimed' }
            ].map((tab) => (
              <Button
                key={tab.id}
                type="button"
                variant={filter === tab.id ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setFilter(tab.id)}
                className="flex-1 min-w-[70px]"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <AlertBanner type="error">{error}</AlertBanner>

      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={5} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No Matching Legacy UIDs"
            description="No 2026–2028 records matched the selected filters."
          />
        ) : (
          <>
            {/* Mobile view */}
            <div className="md:hidden divide-y divide-[#ECEEEB]">
              {rows.map((r) => {
                const badge = getClaimStateBadge(r);
                const canApprove = r.claim_state === 'pending' || r.claim_state === 'rejected';
                return (
                <div key={r.uid} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[14px] font-semibold text-[#991B1B]">{r.uid}</div>
                      <div className="text-[15px] font-semibold text-[#172033]">{r.name}</div>
                      <div className="text-[13px] text-[#475569]">
                        {r.unit_number} &middot; {r.department}
                      </div>
                      <div className="text-[13px] font-medium text-[#172033] tabular-nums mt-1">
                        TNMPVA {r.mandatory_attended}/{r.mandatory_conducted} &middot; Spec {r.special_attended}
                        {Number(r.bonus_pct) > 0 ? ` + ${Number(r.bonus_pct)}%` : ''} &rarr;{' '}
                        <span className="text-emerald-700 font-semibold">{r.base_percentage}%</span>
                      </div>
                      {r.claimed_email && (
                        <div className="text-[13px] text-[#64748B] truncate mt-0.5">{r.claimed_email}</div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canApprove && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        loading={approvingUid === r.uid}
                        onClick={() => handleApproveClaim(r)}
                        className="flex-1 gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal(r)}
                      className="flex-1 gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Attendance
                    </Button>
                    {r.claimed_at && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => setResetTarget(r)}
                        className="flex-1 gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset Claim
                      </Button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>

            {/* Desktop view */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[13px] font-medium text-[#475569]">
                    <th className="py-3 px-4">UID</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Unit &amp; Department</th>
                    <th className="py-3 px-4">Old Attendance (TAPV %)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Claimed Email</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB] text-[15px]">
                  {rows.map((r) => {
                    const badge = getClaimStateBadge(r);
                    const canApprove = r.claim_state === 'pending' || r.claim_state === 'rejected';
                    return (
                    <tr key={r.uid} className="hover:bg-[#F8FAFC]/70">
                      <td className="py-3 px-4 font-mono text-[14px] font-semibold text-[#991B1B] whitespace-nowrap">
                        {r.uid}
                      </td>
                      <td className="py-3 px-4 text-[#172033]">{r.name}</td>
                      <td className="py-3 px-4 text-[#475569]">
                        <div className="font-medium text-[#172033]">{r.unit_number}</div>
                        <div className="text-[13px] text-[#64748B]">{r.department}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                        <div className="text-[14px] font-semibold text-[#172033]">
                          {r.base_percentage}%
                        </div>
                        <div className="text-[12px] text-[#64748B]">
                          M: {r.mandatory_attended}/{r.mandatory_conducted} &middot; S: {r.special_attended}
                          {Number(r.bonus_pct) > 0 ? ` + ${Number(r.bonus_pct)}%` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[13px] font-medium border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#475569] text-[14px]">{r.claimed_email || '—'}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {canApprove && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              loading={approvingUid === r.uid}
                              onClick={() => handleApproveClaim(r)}
                              className="gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(r)}
                            className="gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit Attendance
                          </Button>
                          {r.claimed_at && (
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              onClick={() => setResetTarget(r)}
                              className="gap-1.5"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Reset Claim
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
          </>
        )}
      </div>

      {/* Add Missed 2026-2028 Volunteer Modal */}
      <GlassModal
        open={addOpen}
        onClose={() => !savingAdd && setAddOpen(false)}
        busy={savingAdd}
        title="Add 2026–2028 Legacy Volunteer"
        subtitle="Add a missed volunteer from the 2026–2028 batch so they can verify and claim their NSS PU UID."
        size="lg"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={savingAdd}
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-legacy-volunteer-form"
              variant="primary"
              size="md"
              loading={savingAdd}
            >
              Add to 2026–2028 Batch
            </Button>
          </div>
        }
      >
        <form id="add-legacy-volunteer-form" onSubmit={handleCreateLegacyVolunteer} className="space-y-4">
          {addError && <AlertBanner type="error">{addError}</AlertBanner>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FloatingInput
              id="add_legacy_uid"
              name="uid"
              type="text"
              label="PU NSS UID"
              placeholder="e.g. PUNSS-U1163"
              value={addForm.uid}
              onChange={(e) => setAddForm((p) => ({ ...p, uid: e.target.value.toUpperCase() }))}
              inputClassName="font-mono uppercase"
              required
            />
            <ModernSelect
              id="add_legacy_unit"
              name="unit_number"
              label="NSS Unit"
              value={addForm.unit_number}
              onChange={(e) => setAddForm((p) => ({ ...p, unit_number: e.target.value }))}
              options={units.map((u) => ({ value: u, label: u }))}
              required
            />
          </div>

          <FloatingInput
            id="add_legacy_name"
            name="name"
            type="text"
            label="Full Name of Volunteer"
            placeholder="Enter volunteer full name"
            value={addForm.name}
            onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
            required
          />

          <div className="space-y-2">
            {departments.length > 0 && !addForm.useCustomDepartment ? (
              <ModernSelect
                id="add_legacy_dept"
                name="department"
                label="Department / School / Centre"
                value={addForm.department}
                onChange={(e) => handleAddDepartmentChange(e.target.value)}
                placeholder="Select department"
                options={departments}
                searchable
                required
              />
            ) : (
              <FloatingInput
                id="add_legacy_custom_dept"
                name="customDepartment"
                type="text"
                label="Department / School / Centre"
                placeholder="e.g. Department of Computer Science"
                value={addForm.customDepartment}
                onChange={(e) => setAddForm((p) => ({ ...p, customDepartment: e.target.value }))}
                required
              />
            )}
            {departments.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setAddForm((p) => ({ ...p, useCustomDepartment: !p.useCustomDepartment }))
                }
                className="text-[13px] font-medium text-[#991B1B] hover:underline cursor-pointer"
              >
                {addForm.useCustomDepartment
                  ? 'Select from department list instead'
                  : 'Department not listed? Enter custom name'}
              </button>
            )}
          </div>

          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#64748B]">
              Starting Baseline TAPV (%)
            </span>
            <span className="text-[18px] font-bold text-[#991B1B] tabular-nums">
              {addTapvPreview}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FloatingInput
              id="add_tnmpva"
              name="mandatory_attended"
              type="number"
              min={0}
              label="Mandatory Attended (TNMPVA)"
              value={addForm.mandatory_attended}
              onChange={(e) => setAddForm((p) => ({ ...p, mandatory_attended: e.target.value }))}
              required
            />
            <FloatingInput
              id="add_tnmpuc"
              name="mandatory_conducted"
              type="number"
              min={0}
              label="Mandatory Conducted (TNMPUC)"
              value={addForm.mandatory_conducted}
              onChange={(e) => setAddForm((p) => ({ ...p, mandatory_conducted: e.target.value }))}
              required
            />
            <FloatingInput
              id="add_tnspva"
              name="special_attended"
              type="number"
              min={0}
              label="Special Attended (TNSPVA)"
              value={addForm.special_attended}
              onChange={(e) => setAddForm((p) => ({ ...p, special_attended: e.target.value }))}
              required
            />
            <FloatingInput
              id="add_bonus_pct"
              name="bonus_pct"
              type="number"
              min={0}
              max={100}
              step="0.01"
              label="Late Spot Bonus (%)"
              value={addForm.bonus_pct}
              onChange={(e) => setAddForm((p) => ({ ...p, bonus_pct: e.target.value }))}
              required
            />
          </div>
        </form>
      </GlassModal>

      {/* Edit Historical Attendance Modal */}
      <GlassModal
        open={Boolean(editTarget)}
        onClose={() => !savingEdit && setEditTarget(null)}
        busy={savingEdit}
        title={editTarget ? `Edit Old Attendance — ${editTarget.uid}` : ''}
        subtitle={editTarget ? `${editTarget.name} · ${editTarget.unit_number}` : ''}
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={savingEdit}
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-legacy-attendance-form"
              variant="primary"
              size="md"
              loading={savingEdit}
            >
              Save Attendance
            </Button>
          </div>
        }
      >
        {editTarget && (
          <form id="edit-legacy-attendance-form" onSubmit={handleSaveAttendance} className="space-y-4">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#64748B]">Calculated Baseline TAPV (%)</span>
              <span className="text-[18px] font-bold text-[#991B1B] tabular-nums">
                {modalTapvPreview}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FloatingInput
                id="edit_tnmpva"
                name="mandatory_attended"
                type="number"
                min={0}
                label="Mandatory Attended (TNMPVA)"
                value={editForm.mandatory_attended}
                onChange={(e) => setEditForm((p) => ({ ...p, mandatory_attended: e.target.value }))}
                required
              />
              <FloatingInput
                id="edit_tnmpuc"
                name="mandatory_conducted"
                type="number"
                min={0}
                label="Mandatory Conducted (TNMPUC)"
                value={editForm.mandatory_conducted}
                onChange={(e) => setEditForm((p) => ({ ...p, mandatory_conducted: e.target.value }))}
                required
              />
              <FloatingInput
                id="edit_tnspva"
                name="special_attended"
                type="number"
                min={0}
                label="Special Attended (TNSPVA)"
                value={editForm.special_attended}
                onChange={(e) => setEditForm((p) => ({ ...p, special_attended: e.target.value }))}
                required
              />
              <FloatingInput
                id="edit_bonus_pct"
                name="bonus_pct"
                type="number"
                min={0}
                max={100}
                step="0.01"
                label="Late Spot Bonus (%)"
                value={editForm.bonus_pct}
                onChange={(e) => setEditForm((p) => ({ ...p, bonus_pct: e.target.value }))}
                required
              />
            </div>
          </form>
        )}
      </GlassModal>

      <ConfirmationModal
        open={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        onConfirm={handleConfirmReset}
        loading={resetting}
        variant="danger"
        title={`Reset Claim for ${resetTarget?.uid || ''}?`}
        description="This deletes the linked registration, volunteer profile, any post-claim login created for it, and allows the volunteer to claim their UID again cleanly."
        confirmLabel="Confirm Reset Claim"
        details={
          resetTarget ? (
            <div className="text-[13px] space-y-1">
              <div>
                <span className="text-[#64748B]">UID:</span>{' '}
                <span className="font-mono font-semibold text-[#991B1B]">{resetTarget.uid}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Volunteer:</span> {resetTarget.name} ({resetTarget.unit_number})
              </div>
              <div>
                <span className="text-[#64748B]">Claimed Email:</span> {resetTarget.claimed_email || '—'}
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}
