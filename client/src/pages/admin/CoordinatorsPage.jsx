import { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  KeyRound,
  Loader2,
  Power,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import FieldLabel from '../../components/ui/FieldLabel';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import TableSkeleton from '../../components/ui/TableSkeleton';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];

export default function CoordinatorsPage() {
  const toast = useToast();
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', username: '', unit_number: 'UNIT 1' });
  const [submitting, setSubmitting] = useState(false);
  const [editingCoord, setEditingCoord] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    username: '',
    unit_number: 'UNIT 1',
    status: 'active'
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCoordinators = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await api.get('/admin/coordinators', { background: silent });
      setCoordinators(res.data?.coordinators || []);
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load coordinators.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoordinators();
  }, [loadCoordinators]);

  useAutoRefresh(() => loadCoordinators({ silent: true }), {
    enabled: !editingCoord && !submitting && !savingEdit
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await api.post('/admin/coordinators', form);
      const data = res.data;
      if (data.emailSent) {
        const msg = `Unit Leader created for ${form.unit_number} and temporary password emailed.`;
        setNotice(msg);
        toast.success(msg, 'Unit Leader Created');
      } else {
        const msg = `Unit Leader created, but email failed (${data.emailError}). Temporary password: ${data.temporaryPassword}`;
        setNotice(msg);
        toast.warning(msg, 'Email Delivery Failed');
      }
      setForm({ name: '', email: '', username: '', unit_number: 'UNIT 1' });
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to create coordinator.';
      setError(msg);
      toast.error(msg, 'Creation Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const executeToggleStatus = async (coord) => {
    setError('');
    setNotice('');
    const nextStatus = coord.status === 'active' ? 'inactive' : 'active';
    setConfirmLoading(true);
    try {
      await api.patch(`/admin/coordinators/${coord.id}/status`, { status: nextStatus });
      const msg = `${coord.name} marked as ${nextStatus}.`;
      setNotice(msg);
      toast.success(msg, 'Status Updated');
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update status.';
      setError(msg);
      toast.error(msg, 'Update Failed');
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleToggleStatus = (coord) => {
    const nextStatus = coord.status === 'active' ? 'inactive' : 'active';
    setConfirmState({
      variant: coord.status === 'active' ? 'warning' : 'primary',
      title: `${coord.status === 'active' ? 'Deactivate' : 'Activate'} Unit Leader Account?`,
      description:
        coord.status === 'active'
          ? 'Deactivating this account immediately blocks Unit Leader dashboard login for this account.'
          : 'Activating this account restores dashboard access for this NSS Unit Leader.',
      confirmLabel: coord.status === 'active' ? 'Deactivate Account' : 'Activate Account',
      details: (
        <div>
          <strong className="text-[#172033]">{coord.name}</strong> ({coord.unit_number}) &middot;{' '}
          <span className="font-mono">{coord.email}</span> &rarr; <strong>{nextStatus}</strong>
        </div>
      ),
      action: () => executeToggleStatus(coord)
    });
  };

  const executeResetPassword = async (coord) => {
    setError('');
    setNotice('');
    setConfirmLoading(true);
    try {
      const res = await api.post(`/admin/coordinators/${coord.id}/reset-password`);
      if (res.data.emailSent) {
        const msg = `Password reset and emailed to ${coord.email}.`;
        setNotice(msg);
        toast.success(msg, 'Password Reset');
      } else {
        const msg = `Password reset, but email failed (${res.data.emailError}). Temporary password: ${res.data.temporaryPassword}`;
        setNotice(msg);
        toast.warning(msg, 'Reset Complete (Email Failed)');
      }
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to reset password.';
      setError(msg);
      toast.error(msg, 'Reset Failed');
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleResetPassword = (coord) => {
    setConfirmState({
      variant: 'warning',
      title: 'Reset Unit Leader Temporary Password?',
      description:
        'A new temporary password will be generated and emailed to the Unit Leader. They will be required to change it on next sign-in.',
      confirmLabel: 'Reset & Email Password',
      details: (
        <div>
          <strong className="text-[#172033]">{coord.name}</strong> ({coord.unit_number}) &middot;{' '}
          <span className="font-mono">{coord.email}</span>
        </div>
      ),
      action: () => executeResetPassword(coord)
    });
  };

  const openEditModal = (coord) => {
    setError('');
    setNotice('');
    setModalError('');
    setEditingCoord(coord);
    setEditForm({
      name: coord.name || '',
      email: coord.email || '',
      username: coord.username || '',
      unit_number: coord.unit_number || 'UNIT 1',
      status: coord.status || 'active'
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingCoord) return;
    setError('');
    setNotice('');
    setModalError('');
    setSavingEdit(true);
    try {
      await api.put(`/admin/coordinators/${editingCoord.id}`, editForm);
      const msg = `Unit Leader "${editForm.name}" updated successfully.`;
      setNotice(msg);
      toast.success(msg, 'Changes Saved');
      setEditingCoord(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update coordinator.';
      setModalError(msg);
      toast.error(msg, 'Save Failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const executeDelete = async (coord) => {
    setError('');
    setNotice('');
    setConfirmLoading(true);
    try {
      await api.delete(`/admin/coordinators/${coord.id}`);
      const msg = `Deleted Unit Leader "${coord.name}".`;
      setNotice(msg);
      toast.success(msg, 'Unit Leader Deleted');
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete coordinator.';
      setError(msg);
      toast.error(msg, 'Delete Failed');
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleDelete = (coord) => {
    setConfirmState({
      variant: 'danger',
      title: 'Delete Unit Leader Account?',
      description:
        'This permanently deletes the Unit Leader user account. Historical events, attendance verifications, and announcements created by them will be preserved without an owner link.',
      confirmLabel: 'Delete Unit Leader',
      details: (
        <div>
          <strong className="text-[#172033]">{coord.name}</strong> ({coord.unit_number}) &middot;{' '}
          <span className="font-mono">{coord.email}</span>
        </div>
      ),
      action: () => executeDelete(coord)
    });
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: `${coordinators.length} Unit Accounts` },
          {
            label: `${coordinators.filter((c) => c.status === 'active').length} Active`,
            tone: 'success'
          }
        ]}
        title="NSS Unit Leaders"
        subtitle="Create, edit, manage status, reset temporary passwords, or remove unit-scoped Unit Leader accounts."
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* V14 Bento Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Unit Leaders"
          value={coordinators.length}
          subtext="Configured NSS unit accounts"
          icon={UserPlus}
          accent="crimson"
        />
        <StatCard
          label="Active Accounts"
          value={coordinators.filter((c) => c.status === 'active').length}
          subtext="Authorized for attendance & events"
          icon={Power}
          tone="emerald"
        />
        <StatCard
          label="Disabled Accounts"
          value={coordinators.filter((c) => c.status !== 'active').length}
          subtext="Suspended login access"
          icon={KeyRound}
          tone="amber"
        />
      </div>

      {/* Create Unit Leader Form */}
      <div className="bg-white rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-[#E2E8F0] p-6">
        <h2 className="text-base font-semibold text-[#172033] mb-4 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#991B1B]" strokeWidth={1.6} /> Add New Unit Leader
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <FloatingInput
            id="coord_name"
            name="name"
            type="text"
            label="Full Name"
            placeholder="e.g. Dr. Ramesh Kumar"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <FloatingInput
            id="coord_email"
            name="email"
            type="email"
            label="Email Address"
            placeholder="officer@pondiuni.ac.in"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          <FloatingInput
            id="coord_username"
            name="username"
            type="text"
            label="Username"
            hint="Optional"
            placeholder="unit1_officer"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <div className="flex gap-2.5 items-start">
            <div className="flex-1 min-w-0">
              <ModernSelect
                id="coord_unit"
                name="unit_number"
                label="NSS Unit"
                value={form.unit_number}
                onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
                options={UNITS}
                required
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[50px] inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer shrink-0 transition-colors duration-150 shadow-sm"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? 'Adding...' : 'Create'}
            </button>
          </div>
        </form>
      </div>

      {/* Coordinators Table & Mobile Cards */}
      <div className="bg-white rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-[#E2E8F0] overflow-hidden">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {loading ? (
            <TableSkeleton rows={4} mobileOnly />
          ) : coordinators.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="No Unit Leaders Created Yet"
              description="Use the form above to add Programme Officer accounts for NSS units."
            />
          ) : (
            coordinators.map((c) => (
              <div key={c.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] text-sm">{c.name}</div>
                    <div className="text-xs text-[#64748B] truncate">
                      {c.email}
                      {c.username ? ` · @${c.username}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-medium text-xs">
                      {c.unit_number}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${
                        c.status === 'active'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                </div>
                <div className="text-xs text-[#64748B] tabular-nums">
                  Last Login: {c.last_login ? new Date(c.last_login).toLocaleString('en-IN') : 'Never'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleResetPassword(c)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" strokeWidth={1.5} /> Reset Password
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(c)}
                    className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      c.status === 'active'
                        ? 'bg-red-50 text-red-700 hover:bg-red-100'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {c.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                    title="Edit Unit Leader"
                  >
                    <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Delete Unit Leader"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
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
                <th className="py-3 px-4">Unit Leader</th>
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Login</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <TableSkeleton rows={4} columns={5} desktopOnly />
                  </td>
                </tr>
              ) : coordinators.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={UserPlus}
                      title="No Unit Leaders Created Yet"
                      description="Use the form above to add Programme Officer accounts for NSS units."
                    />
                  </td>
                </tr>
              ) : (
                coordinators.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{c.name}</div>
                      <div className="text-xs text-[#64748B]">
                        {c.email}
                        {c.username ? ` · @${c.username}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-medium text-xs">
                        {c.unit_number}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          c.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] tabular-nums">
                      {c.last_login ? new Date(c.last_login).toLocaleString('en-IN') : 'Never'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleResetPassword(c)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      >
                        <KeyRound className="w-4 h-4" strokeWidth={1.5} /> Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors duration-150 ${
                          c.status === 'active'
                            ? 'bg-red-50 text-red-700 hover:bg-red-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-4 h-4" strokeWidth={1.5} />
                        {c.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer align-middle transition-colors duration-150"
                        title="Edit Unit Leader"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer align-middle transition-colors duration-150"
                        title="Delete Unit Leader"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Coordinator Modal */}
      {editingCoord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18)] border border-[#E2E8F0] p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
              <h2 className="text-lg font-bold text-[#0F172A]">Edit Unit Leader</h2>
              <button
                type="button"
                onClick={() => setEditingCoord(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-sm">
              {modalError && (
                <AlertBanner type="error">{modalError}</AlertBanner>
              )}
              <FloatingInput
                id="edit_coord_name"
                name="name"
                type="text"
                label="Full Name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
              />

              <FloatingInput
                id="edit_coord_email"
                name="email"
                type="email"
                label="Email Address"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
              />

              <FloatingInput
                id="edit_coord_username"
                name="username"
                type="text"
                label="Username"
                hint="Optional"
                value={editForm.username}
                onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
              />

              <ModernSelect
                id="edit_coord_unit"
                name="unit_number"
                label="NSS Unit"
                value={editForm.unit_number}
                onChange={(e) => setEditForm({ ...editForm, unit_number: e.target.value })}
                options={UNITS}
                required
              />

              <div>
                <FieldLabel htmlFor="edit_coord_status" required>Account Status</FieldLabel>
                <ChoiceGroup
                  id="edit_coord_status"
                  name="status"
                  variant="segmented"
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  layout="grid-2"
                  options={[
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Inactive' }
                  ]}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditingCoord(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        open={Boolean(confirmState)}
        onClose={() => !confirmLoading && setConfirmState(null)}
        onConfirm={() => confirmState?.action?.()}
        loading={confirmLoading}
        variant={confirmState?.variant || 'primary'}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        details={confirmState?.details || null}
      />
    </div>
  );
}
