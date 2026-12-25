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
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import FieldLabel from '../../components/ui/FieldLabel';
import FloatingInput from '../../components/ui/FloatingInput';
import GlassModal from '../../components/ui/GlassModal';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import TableSkeleton from '../../components/ui/TableSkeleton';
import FacetDataTable from '@/components/ui/facet-data-table';
import { Button } from '@/components/ui/button';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];

export default function CoordinatorsPage() {
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: '',
    email: '',
    username: '',
    position: '',
    unit_number: 'UNIT 1'
  });
  const [submitting, setSubmitting] = useState(false);
  const [editingCoord, setEditingCoord] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    username: '',
    position: '',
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
        notify.success(msg);
      } else {
        const msg = `Unit Leader created, but email failed (${data.emailError}). Temporary password: ${data.temporaryPassword}`;
        setNotice(msg);
        notify.warning(msg);
      }
      setForm({ name: '', email: '', username: '', position: '', unit_number: 'UNIT 1' });
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to create coordinator.';
      setError(msg);
      notify.error(msg);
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
      notify.success(msg);
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update status.';
      setError(msg);
      notify.error(msg);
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
          <span>{coord.email}</span> &rarr; <strong>{nextStatus}</strong>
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
        notify.success(msg);
      } else {
        const msg = `Password reset, but email failed (${res.data.emailError}). Temporary password: ${res.data.temporaryPassword}`;
        setNotice(msg);
        notify.warning(msg);
      }
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to reset password.';
      setError(msg);
      notify.error(msg);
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
          <span>{coord.email}</span>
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
      position: coord.position || '',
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
      notify.success(msg);
      setEditingCoord(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update coordinator.';
      setModalError(msg);
      notify.error(msg);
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
      notify.success(msg);
      setConfirmState(null);
      await loadCoordinators();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete coordinator.';
      setError(msg);
      notify.error(msg);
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
          <span>{coord.email}</span>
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
      <div className="bg-[#FDFDFC] rounded-[22px] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] border border-[#E3E7E4] p-6">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#172033] mb-4 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4" strokeWidth={1.6} />
          </span>
          Add New Unit Leader
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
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
            id="coord_position"
            name="position"
            type="text"
            label="Position"
            hint="Optional"
            placeholder="e.g. Programme Officer / Unit Leader"
            value={form.position}
            onChange={(e) => setForm({ ...form, position: e.target.value })}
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
          <div className="flex gap-2.5 items-start sm:col-span-2 lg:col-span-1">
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
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              className="min-h-[50px] shrink-0"
            >
              {submitting ? 'Adding...' : 'Create'}
            </Button>
          </div>
        </form>
      </div>

      {/* Coordinators Table & Mobile Cards */}
      <div className="bg-[#FDFDFC] rounded-[22px] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] border border-[#E3E7E4] overflow-hidden">
        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-[#ECEEEB]">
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
                    <div className="font-medium text-[#0F172A] text-[15px]">{c.name}</div>
                    {c.position && (
                      <div className="text-[13px] font-medium text-[#991B1B] mt-0.5">
                        {c.position}
                      </div>
                    )}
                    <div className="text-[13px] font-medium text-[#64748B] truncate">
                      {c.email}
                      {c.username ? ` · @${c.username}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-medium text-[13px]">
                      {c.unit_number}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[13px] font-medium border whitespace-nowrap ${
                        c.status === 'active'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                </div>
                <div className="text-[13px] font-medium text-[#64748B] tabular-nums">
                  Last Login: {c.last_login ? new Date(c.last_login).toLocaleString('en-IN') : 'Never'}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleResetPassword(c)}
                  >
                    <KeyRound className="w-3.5 h-3.5" strokeWidth={1.5} /> Reset Password
                  </Button>
                  <Button
                    type="button"
                    variant={c.status === 'active' ? 'danger' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleStatus(c)}
                  >
                    <Power className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {c.status === 'active' ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => openEditModal(c)}
                    aria-label={`Edit ${c.name}`}
                    title="Edit Unit Leader"
                  >
                    <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="icon"
                    onClick={() => handleDelete(c)}
                    aria-label={`Delete ${c.name}`}
                    title="Delete Unit Leader"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Facet Data Table */}
        <div className="hidden md:block p-4">
          {loading ? (
            <TableSkeleton rows={4} columns={5} desktopOnly />
          ) : coordinators.length === 0 ? (
            <EmptyState
              icon={UserPlus}
              title="No Unit Leaders Created Yet"
              description="Use the form above to add Programme Officer accounts for NSS units."
            />
          ) : (
            <FacetDataTable
              caption="Unit Leaders"
              data={coordinators}
              pageSize={8}
              className="border-0 shadow-none p-0"
              searchKeys={['name', 'position', 'email', 'username', 'unit_number', 'status']}
              columns={[
                {
                  key: 'name',
                  header: 'Unit Leader',
                  sortable: true,
                  cell: (c) => (
                    <div>
                      <div className="font-medium text-[#0F172A]">{c.name}</div>
                      <div className="text-[13px] font-medium text-[#64748B]">
                        {c.email}
                        {c.username ? ` · @${c.username}` : ''}
                      </div>
                    </div>
                  )
                },
                {
                  key: 'position',
                  header: 'Position',
                  sortable: true,
                  cell: (c) =>
                    c.position ? (
                      <span className="text-[14px] font-medium text-[#172033]">{c.position}</span>
                    ) : (
                      <span className="text-[13px] text-[#94A3B8]">—</span>
                    )
                },
                {
                  key: 'unit_number',
                  header: 'Unit',
                  facet: true,
                  cell: (c) => (
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-medium text-[13px]">
                      {c.unit_number}
                    </span>
                  )
                },
                {
                  key: 'status',
                  header: 'Status',
                  facet: true,
                  cell: (c) => (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium border capitalize whitespace-nowrap ${
                        c.status === 'active'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {c.status}
                    </span>
                  )
                },
                {
                  key: 'last_login',
                  header: 'Last Login',
                  sortable: true,
                  cell: (c) => (
                    <span className="text-[13px] font-medium text-[#64748B] tabular-nums">
                      {c.last_login ? new Date(c.last_login).toLocaleString('en-IN') : 'Never'}
                    </span>
                  )
                },
                {
                  key: 'id',
                  header: 'Actions',
                  align: 'right',
                  cell: (c) => (
                    <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleResetPassword(c)}
                      >
                        <KeyRound className="w-3.5 h-3.5" strokeWidth={1.5} /> Reset Password
                      </Button>
                      <Button
                        type="button"
                        variant={c.status === 'active' ? 'danger' : 'primary'}
                        size="sm"
                        onClick={() => handleToggleStatus(c)}
                      >
                        <Power className="w-3.5 h-3.5" strokeWidth={1.5} />
                        {c.status === 'active' ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal(c)}
                        title="Edit Unit Leader"
                        aria-label={`Edit ${c.name}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => handleDelete(c)}
                        title="Delete Unit Leader"
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  )
                }
              ]}
            />
          )}
        </div>
      </div>

      {/* Edit Coordinator Modal */}
      <GlassModal
        open={Boolean(editingCoord)}
        onClose={() => !savingEdit && setEditingCoord(null)}
        busy={savingEdit}
        title="Edit Unit Leader"
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={savingEdit}
              onClick={() => setEditingCoord(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-coord-form"
              variant="primary"
              size="md"
              loading={savingEdit}
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      >
        <form id="edit-coord-form" onSubmit={handleSaveEdit} className="space-y-4 text-sm">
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
            id="edit_coord_position"
            name="position"
            type="text"
            label="Position"
            hint="Optional"
            placeholder="e.g. Programme Officer / Unit Leader"
            value={editForm.position}
            onChange={(e) => setEditForm({ ...editForm, position: e.target.value })}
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
        </form>
      </GlassModal>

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
