import { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  KeyRound,
  Power,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import StatusBadge from '../../components/ui/StatusBadge';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];

export default function CoordinatorsPage() {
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
        setNotice(`Coordinator created for ${form.unit_number} and temporary password emailed.`);
      } else {
        setNotice(
          `Coordinator created, but email failed (${data.emailError}). Temporary password: ${data.temporaryPassword}`
        );
      }
      setForm({ name: '', email: '', username: '', unit_number: 'UNIT 1' });
      await loadCoordinators();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create coordinator.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (coord) => {
    setError('');
    setNotice('');
    const nextStatus = coord.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/admin/coordinators/${coord.id}/status`, { status: nextStatus });
      setNotice(`${coord.name} marked as ${nextStatus}.`);
      await loadCoordinators();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update status.');
    }
  };

  const handleResetPassword = async (coord) => {
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/admin/coordinators/${coord.id}/reset-password`);
      if (res.data.emailSent) {
        setNotice(`Password reset and emailed to ${coord.email}.`);
      } else {
        setNotice(
          `Password reset, but email failed (${res.data.emailError}). Temporary password: ${res.data.temporaryPassword}`
        );
      }
      await loadCoordinators();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password.');
    }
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
      setNotice(`Coordinator "${editForm.name}" updated successfully.`);
      setEditingCoord(null);
      await loadCoordinators();
    } catch (err) {
      setModalError(err.response?.data?.error || 'Failed to update coordinator.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (coord) => {
    if (
      !window.confirm(
        `Delete coordinator "${coord.name}" (${coord.email})? Events, attendance verifications, and announcements they created will remain with no creator link.`
      )
    ) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await api.delete(`/admin/coordinators/${coord.id}`);
      setNotice(`Deleted coordinator "${coord.name}".`);
      await loadCoordinators();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete coordinator.');
    }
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
        title="NSS Unit Coordinators"
        subtitle="Create, edit, manage status, reset temporary passwords, or remove unit-scoped Programme Officer accounts."
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Create Coordinator Form */}
      <div className="bg-white rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-[#E2E8F0] p-6">
        <h2 className="text-base font-semibold text-[#0F172A] mb-4 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} /> Add New Unit Coordinator
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Full Name *</label>
            <input
              type="text"
              placeholder="e.g. Dr. Ramesh Kumar"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Email Address *</label>
            <input
              type="email"
              placeholder="officer@pondiuni.ac.in"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Username (Optional)</label>
            <input
              type="text"
              placeholder="unit1_officer"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">NSS Unit *</label>
              <select
                value={form.unit_number}
                onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2.5 text-sm"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer shrink-0 transition-colors duration-150"
            >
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
            <div className="py-8 text-center text-sm text-[#64748B]">Loading coordinators</div>
          ) : coordinators.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#64748B]">No coordinators created yet</div>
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
                    title="Edit coordinator"
                  >
                    <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Delete coordinator"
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
                <th className="py-3 px-4">Coordinator</th>
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Login</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#64748B]">
                    Loading coordinators
                  </td>
                </tr>
              ) : coordinators.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#64748B]">
                    No coordinators created yet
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
                        title="Edit coordinator"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer align-middle transition-colors duration-150"
                        title="Delete coordinator"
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
              <h2 className="text-lg font-bold text-[#0F172A]">Edit Coordinator</h2>
              <button
                type="button"
                onClick={() => setEditingCoord(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 text-sm">
              {modalError && (
                <AlertBanner type="error">{modalError}</AlertBanner>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">Full Name *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">Email Address *</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">Username (Optional)</label>
                <input
                  type="text"
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">NSS Unit *</label>
                  <select
                    value={editForm.unit_number}
                    onChange={(e) => setEditForm({ ...editForm, unit_number: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Status *</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  >
                    <option value="active">active</option>
                    <option value="inactive">inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditingCoord(null)}
                  className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
