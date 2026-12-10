import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  Edit3,
  MapPin,
  Plus,
  QrCode,
  Trash2,
  Users,
  X
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];
const STATUSES = ['draft', 'open', 'live', 'closed', 'cancelled'];

const EMPTY_FORM = {
  title: '',
  description: '',
  event_date: '',
  start_time: '09:00',
  end_time: '12:00',
  venue: '',
  hours_credit: '3',
  unit_number: '',
  status: 'open'
};

export default function EventsManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const rolePrefix = isAdmin ? '/admin' : '/coordinator';

  const [events, setEvents] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [signupsModalEvent, setSignupsModalEvent] = useState(null);
  const [signups, setSignups] = useState([]);
  const [selectedSignupIds, setSelectedSignupIds] = useState([]);

  const loadEvents = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/events', {
          params: statusFilter ? { status: statusFilter } : {},
          background: silent
        });
        setEvents(res.data?.events || []);
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load events.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter]
  );

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useAutoRefresh(() => loadEvents({ silent: true }), {
    enabled: !showModal && !signupsModalEvent
  });

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      unit_number: isAdmin ? '' : user?.unit_number || ''
    });
    setShowModal(true);
  };

  const openEditModal = (ev) => {
    setEditingId(ev.id);
    setForm({
      title: ev.title,
      description: ev.description || '',
      event_date: ev.event_date,
      start_time: ev.start_time,
      end_time: ev.end_time,
      venue: ev.venue,
      hours_credit: String(ev.hours_credit),
      unit_number: ev.unit_number || '',
      status: ev.status
    });
    setShowModal(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        hours_credit: parseFloat(form.hours_credit),
        unit_number: isAdmin ? form.unit_number || null : user?.unit_number
      };
      if (editingId) {
        await api.put(`/events/${editingId}`, payload);
        setNotice('Event updated successfully.');
      } else {
        await api.post('/events', payload);
        setNotice('Event created successfully.');
      }
      setShowModal(false);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save event.');
    }
  };

  const handleStatusChange = async (ev, newStatus) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${ev.id}/status`, { status: newStatus });
      setNotice(`Event "${ev.title}" marked as ${newStatus}.`);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update event status.');
    }
  };

  const handleDelete = async (ev) => {
    if (!window.confirm(`Delete event "${ev.title}"? This also removes its signups.`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/events/${ev.id}`);
      setNotice(`Deleted event "${ev.title}".`);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete event.');
    }
  };

  const openSignupsModal = async (ev) => {
    setSignupsModalEvent(ev);
    setSelectedSignupIds([]);
    try {
      const res = await api.get(`/events/${ev.id}/signups`);
      setSignups(res.data?.signups || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load signups.');
    }
  };

  const handleSignupDecision = async (signupId, status) => {
    try {
      await api.patch(`/events/${signupsModalEvent.id}/signups/${signupId}`, { status });
      const res = await api.get(`/events/${signupsModalEvent.id}/signups`);
      setSignups(res.data?.signups || []);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update signup.');
    }
  };

  const handleBulkSignupDecision = async (status) => {
    if (selectedSignupIds.length === 0) return;
    try {
      await api.post(`/events/${signupsModalEvent.id}/signups/bulk`, {
        signupIds: selectedSignupIds,
        status
      });
      setSelectedSignupIds([]);
      const res = await api.get(`/events/${signupsModalEvent.id}/signups`);
      setSignups(res.data?.signups || []);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Bulk signup update failed.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: `${events.length} Events` },
          {
            label: `${events.filter((e) => e.status === 'live').length} Live Now`,
            tone: events.some((e) => e.status === 'live') ? 'success' : 'neutral',
            dot: events.some((e) => e.status === 'live')
          }
        ]}
        title="NSS Events & Sign-ups"
        subtitle={
          isAdmin
            ? 'Schedule unit-specific or university-wide events, review volunteer sign-ups, and launch live QR attendance.'
            : `Create, review sign-ups, and run live attendance events for ${user?.unit_number}.`
        }
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold cursor-pointer transition-colors duration-150"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} /> Create Event
          </button>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === ''
                ? 'bg-[#0F1F5C] text-white'
                : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-slate-100'
            }`}
          >
            All Statuses
          </button>
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#0F1F5C] text-white'
                  : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0] hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <span className="text-xs font-mono text-[#64748B] tabular-nums">
          Showing {events.length} event{events.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-full py-10 text-center text-sm text-[#64748B]">
            Loading events...
          </div>
        ) : events.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
            <EmptyState
              icon={CalendarDays}
              title="No NSS Events Found"
              description="No events match the selected filter. Create a new event to open volunteer sign-ups."
            />
          </div>
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold bg-[#EEF2FF] text-[#0F1F5C] mb-1.5">
                      {ev.unit_number || 'ALL UNITS'}
                    </span>
                    <h2 className="text-lg font-semibold text-[#0F172A]">{ev.title}</h2>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                      ev.status === 'live'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : ev.status === 'open'
                        ? 'bg-[#EEF2FF] text-[#0F1F5C] border-[#0F1F5C]/15'
                        : ev.status === 'cancelled'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
                    }`}
                  >
                    {ev.status === 'live' && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                    )}
                    {ev.status}
                  </span>
                </div>

                {ev.description && (
                  <p className="text-xs sm:text-sm text-[#475569] mt-2 line-clamp-2">
                    {ev.description}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-[#475569] tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                    <span>{ev.event_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                    <span>
                      {ev.start_time} - {ev.end_time} ({ev.hours_credit} hrs)
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                    <span>{ev.venue}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#475569] tabular-nums">
                  Signups: <strong className="font-semibold text-[#0F172A]">{ev.approved_signups}</strong>{' '}
                  approved &middot;{' '}
                  <strong className="font-semibold text-[#0F172A]">{ev.pending_signups}</strong> pending
                </div>

                {ev.canManage && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={ev.status}
                      onChange={(e) => handleStatusChange(ev, e.target.value)}
                      className="rounded-lg border border-[#CBD5E1] px-2 py-1 text-xs font-semibold bg-white text-[#0F172A]"
                    >
                      {STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => openSignupsModal(ev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-[#0F172A] text-xs font-semibold cursor-pointer transition-colors duration-150"
                    >
                      <Users className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Signups
                    </button>
                    <Link
                      to={`${rolePrefix}/events/${ev.id}/live`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold transition-colors duration-150"
                    >
                      <QrCode className="w-4 h-4" strokeWidth={1.5} /> Live &amp; Attendance
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(ev)}
                      className="p-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      title="Edit"
                    >
                      <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ev)}
                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer transition-colors duration-150"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create/Edit Event Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18)] border border-[#E2E8F0] p-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
              <h2 className="text-lg font-bold text-[#0F172A]">
                {editingId ? 'Edit Event' : 'Create New NSS Event'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">Event Title *</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Date *</label>
                  <input
                    type="date"
                    value={form.event_date}
                    onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Start Time *</label>
                  <input
                    type="time"
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">End Time *</label>
                  <input
                    type="time"
                    value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Venue *</label>
                  <input
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Hours Credit *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="100"
                    value={form.hours_credit}
                    onChange={(e) => setForm({ ...form, hours_credit: e.target.value })}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isAdmin && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1">Target Unit</label>
                    <select
                      value={form.unit_number}
                      onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                    >
                      <option value="">All Units</option>
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3 py-2"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold cursor-pointer"
                >
                  {editingId ? 'Save Event' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Signups Management Modal */}
      {signupsModalEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-[0_12px_32px_-4px_rgba(15,23,42,0.18)] border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Signups &mdash; {signupsModalEvent.title}
                </h2>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {signups.length} volunteer signups
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSignupsModalEvent(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {selectedSignupIds.length > 0 && (
              <div className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-xs font-bold">{selectedSignupIds.length} selected:</span>
                <button
                  type="button"
                  onClick={() => handleBulkSignupDecision('approved')}
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Bulk Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkSignupDecision('rejected')}
                  className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  Bulk Reject
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                    <th className="py-2 px-3">
                      <input
                        type="checkbox"
                        checked={signups.length > 0 && selectedSignupIds.length === signups.length}
                        onChange={() =>
                          setSelectedSignupIds(
                            selectedSignupIds.length === signups.length
                              ? []
                              : signups.map((s) => s.id)
                          )
                        }
                      />
                    </th>
                    <th className="py-2 px-3">Volunteer</th>
                    <th className="py-2 px-3">Unit / Dept</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {signups.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No signups yet.
                      </td>
                    </tr>
                  ) : (
                    signups.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={selectedSignupIds.includes(s.id)}
                            onChange={() =>
                              setSelectedSignupIds((prev) =>
                                prev.includes(s.id)
                                  ? prev.filter((x) => x !== s.id)
                                  : [...prev, s.id]
                              )
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{s.volunteer_name}</div>
                          <div className="text-xs text-slate-500">
                            {s.reg_code} &bull; {s.volunteer_email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs">
                          <span className="font-bold text-[#0F1F5C]">{s.unit_number}</span> &bull;{' '}
                          {s.department}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              s.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.status === 'rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                          {s.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleSignupDecision(s.id, 'approved')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {s.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleSignupDecision(s.id, 'rejected')}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
