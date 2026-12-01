import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Power, UserPlus, Users } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];

export default function CoordinatorsPage() {
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', username: '', unit_number: 'UNIT 1' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCoordinators = async () => {
    try {
      const res = await api.get('/admin/coordinators');
      setCoordinators(res.data?.coordinators || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load coordinators.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCoordinators();
  }, []);

  useAutoRefresh(loadCoordinators);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
          <Users className="w-6 h-6" /> NSS Unit Coordinators
        </h1>
        <p className="text-sm text-slate-600">
          Create unit-scoped coordinator accounts, deactivate access, or reset temporary passwords.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-4 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-4 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create Coordinator Form */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
        <h2 className="text-base font-extrabold text-[#0F1F5C] mb-4 flex items-center gap-2">
          <UserPlus className="w-4 h-4" /> Add New Unit Coordinator
        </h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            type="text"
            placeholder="Full Name *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="email"
            placeholder="Email Address *"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
            className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            placeholder="Username (Optional)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
          <div className="flex gap-2">
            <select
              value={form.unit_number}
              onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-bold cursor-pointer shrink-0"
            >
              {submitting ? 'Adding...' : 'Create'}
            </button>
          </div>
        </form>
      </div>

      {/* Coordinators Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 px-4 font-bold">Coordinator</th>
                <th className="py-3 px-4 font-bold">Unit</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold">Last Login</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading coordinators...
                  </td>
                </tr>
              ) : coordinators.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No coordinators created yet.
                  </td>
                </tr>
              ) : (
                coordinators.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500">
                        {c.email}
                        {c.username ? ` • @${c.username}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#0F1F5C] font-bold text-xs">
                        {c.unit_number}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          c.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {c.last_login ? new Date(c.last_login).toLocaleString('en-IN') : 'Never'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleResetPassword(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          c.status === 'active'
                            ? 'bg-red-50 text-red-700 hover:bg-red-100'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {c.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
