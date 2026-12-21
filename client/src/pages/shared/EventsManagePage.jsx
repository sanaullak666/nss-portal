import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  Edit3,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import FieldLabel from '../../components/ui/FieldLabel';
import FloatingInput from '../../components/ui/FloatingInput';
import GlassModal from '../../components/ui/GlassModal';
import ModernCheckbox from '../../components/ui/ModernCheckbox';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';
import ModernTextarea from '../../components/ui/ModernTextarea';
import NoSearchResults from '../../components/ui/NoSearchResults';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];
const STATUSES = ['draft', 'scheduled', 'open', 'live', 'closed', 'cancelled'];

function getTodayIstYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

const EMPTY_FORM = {
  title: '',
  description: '',
  event_date: '',
  start_time: '09:00',
  end_time: '12:00',
  venue: '',
  unit_number: '',
  schedule_mode: 'immediate',
  open_date: getTodayIstYmd(),
  open_time: '08:00',
  status: 'open',
  geofence_enabled: false,
  venue_lat: '',
  venue_lng: '',
  geofence_radius_m: '150'
};
const GEOFENCE_RADIUS_PRESETS = ['50', '100', '150', '300', '500'];

export default function EventsManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const rolePrefix = isAdmin ? '/admin' : '/coordinator';

  const [events, setEvents] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [signupsModalEvent, setSignupsModalEvent] = useState(null);
  const [signups, setSignups] = useState([]);
  const [selectedSignupIds, setSelectedSignupIds] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [locatingVenue, setLocatingVenue] = useState(false);
  const [venueGpsAccuracy, setVenueGpsAccuracy] = useState(null);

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
    setVenueGpsAccuracy(null);
    setForm({
      ...EMPTY_FORM,
      open_date: getTodayIstYmd(),
      unit_number: isAdmin ? '' : user?.unit_number || ''
    });
    setShowModal(true);
  };

  const openEditModal = (ev) => {
    setEditingId(ev.id);
    setVenueGpsAccuracy(null);
    const hasScheduledOpen = Boolean(ev.open_date && ev.open_time);
    setForm({
      title: ev.title,
      description: ev.description || '',
      event_date: ev.event_date,
      start_time: ev.start_time,
      end_time: ev.end_time,
      venue: ev.venue,
      unit_number: ev.unit_number || '',
      schedule_mode: hasScheduledOpen ? 'scheduled' : 'immediate',
      open_date: ev.open_date || getTodayIstYmd(),
      open_time: ev.open_time || '08:00',
      status: ev.status,
      geofence_enabled: Boolean(ev.geofence_enabled),
      venue_lat: ev.venue_lat !== null && ev.venue_lat !== undefined ? String(ev.venue_lat) : '',
      venue_lng: ev.venue_lng !== null && ev.venue_lng !== undefined ? String(ev.venue_lng) : '',
      geofence_radius_m: String(ev.geofence_radius_m || 150)
    });
    setShowModal(true);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      notify.error('Location is not supported by this browser');
      return;
    }
    setLocatingVenue(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6);
        const lng = position.coords.longitude.toFixed(6);
        setForm((prev) => ({
          ...prev,
          geofence_enabled: true,
          venue_lat: lat,
          venue_lng: lng
        }));
        setVenueGpsAccuracy(Math.round(position.coords.accuracy || 0));
        setLocatingVenue(false);
        notify.success('Venue GPS location pinned');
      },
      (geoErr) => {
        setLocatingVenue(false);
        if (geoErr.code === 1) {
          notify.error('Location permission denied. Allow GPS access or enter coordinates manually.');
        } else if (geoErr.code === 3) {
          notify.error('GPS lookup timed out. Try again outdoors or enter coordinates.');
        } else {
          notify.error('Could not determine device location. Enter coordinates manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (form.geofence_enabled && (!String(form.venue_lat).trim() || !String(form.venue_lng).trim())) {
      const msg = 'Pin venue GPS coordinates or enter Latitude & Longitude for Geo-Fenced Attendance.';
      setError(msg);
      notify.error(msg);
      return;
    }
    try {
      const payload = {
        ...form,
        unit_number: isAdmin ? form.unit_number || null : user?.unit_number,
        geofence_enabled: Boolean(form.geofence_enabled),
        venue_lat: String(form.venue_lat).trim() === '' ? null : Number(form.venue_lat),
        venue_lng: String(form.venue_lng).trim() === '' ? null : Number(form.venue_lng),
        geofence_radius_m: Number(form.geofence_radius_m || 150),
        status:
          form.schedule_mode === 'scheduled' && !['draft', 'cancelled'].includes(form.status)
            ? 'scheduled'
            : form.status
      };
      if (editingId) {
        await api.put(`/events/${editingId}`, payload);
        setNotice('Event updated successfully.');
        notify.success('Event details updated');
      } else {
        await api.post('/events', payload);
        setNotice('Event created successfully.');
        notify.success('New NSS event created');
      }
      setShowModal(false);
      await loadEvents();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to save event.';
      setError(msg);
      notify.error(msg);
    }
  };

  const handleStatusChange = async (ev, newStatus) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${ev.id}/status`, { status: newStatus });
      const msg = `Event "${ev.title}" marked as ${newStatus}.`;
      setNotice(msg);
      notify.success(msg);
      await loadEvents({ silent: true });
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update event status.';
      setError(msg);
      notify.error(msg);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    setNotice('');
    setDeleting(true);
    try {
      await api.delete(`/events/${deleteTarget.id}`);
      const msg = `Deleted event "${deleteTarget.title}".`;
      setNotice(msg);
      notify.success(msg);
      setDeleteTarget(null);
      await loadEvents();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete event.';
      setError(msg);
      notify.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = (ev) => {
    setDeleteTarget(ev);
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

  const filteredEvents = events.filter((ev) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(ev.title || '').toLowerCase().includes(q) ||
      String(ev.venue || '').toLowerCase().includes(q) ||
      String(ev.unit_number || 'ALL UNITS').toLowerCase().includes(q)
    );
  });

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
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} /> Create Event
          </button>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* V14 Bento Event Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Events"
          value={events.length}
          subtext="All unit & university events"
          icon={CalendarDays}
          accent="crimson"
        />
        <StatCard
          label="Open / Live Now"
          value={events.filter((e) => e.status === 'open' || e.status === 'live').length}
          subtext="Accepting signups or QR check-ins"
          icon={QrCode}
          tone="emerald"
        />
        <StatCard
          label="Scheduled"
          value={events.filter((e) => e.status === 'scheduled').length}
          subtext="Auto-opens at set IST time"
          icon={Clock}
          tone="blue"
        />
        <StatCard
          label="Completed / Closed"
          value={events.filter((e) => e.status === 'closed').length}
          subtext="Finalized event records"
          icon={Users}
          tone="navy"
        />
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F1F5F9]">
          <button
            type="button"
            onClick={() => setStatusFilter('')}
            className={`px-3.5 min-h-[34px] rounded-full text-xs font-semibold transition-all cursor-pointer ${
              statusFilter === ''
                ? 'bg-[#172033] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#172033]'
            }`}
          >
            All Statuses
          </button>
          {STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 min-h-[34px] rounded-full text-xs font-semibold capitalize transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#172033] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#172033]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div className="w-full sm:w-64">
            <FloatingInput
              id="events_manage_search"
              name="searchQuery"
              type="text"
              label="Search Events"
              placeholder="Title, venue, or unit..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              icon={Search}
            />
          </div>
          <span className="text-xs font-mono text-[#64748B] tabular-nums whitespace-nowrap">
            Showing {filteredEvents.length} event{filteredEvents.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-full bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
            <TableSkeleton rows={4} columns={4} />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
            {statusFilter || searchQuery.trim() ? (
              <NoSearchResults
                title="No Matching NSS Events"
                description="No events match your current search or status filter."
                onReset={() => {
                  setStatusFilter('');
                  setSearchQuery('');
                }}
                resetLabel="Reset Filters"
              />
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="No NSS Events Found"
                description="Create your first NSS event or camp to open volunteer registrations and attendance."
              />
            )}
          </div>
        ) : (
          filteredEvents.map((ev) => (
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
                        : ev.status === 'scheduled'
                        ? 'bg-blue-50 text-[#2563EB] border-blue-200'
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
                      {ev.start_time} - {ev.end_time}
                    </span>
                  </div>
                  <div className="col-span-2 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#64748B] shrink-0" strokeWidth={1.5} />
                      <span>{ev.venue}</span>
                    </div>
                    {ev.geofence_enabled && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                        <ShieldCheck className="w-3 h-3" strokeWidth={1.8} />
                        Geo-Fence &middot; {ev.geofence_radius_m || 150}m
                      </span>
                    )}
                  </div>
                  {ev.signup_opening_display && (
                    <div className="col-span-2 flex items-center gap-1.5 text-[11px] font-medium text-[#2563EB]">
                      <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      <span>Sign-ups open: {ev.signup_opening_display}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#475569] tabular-nums">
                  Signups: <strong className="font-semibold text-[#0F172A]">{ev.approved_signups}</strong>{' '}
                  approved &middot;{' '}
                  <strong className="font-semibold text-[#0F172A]">{ev.pending_signups}</strong> pending
                </div>

                {ev.canManage && (
                  <div className="flex flex-wrap items-center gap-2 lg:gap-1.5 w-full sm:w-auto">
                    <div className="min-w-[136px] lg:min-w-0 lg:w-[112px] flex-1 sm:flex-none">
                      <ModernSelect
                        size="sm"
                        align="right"
                        popoverMinWidth
                        value={ev.status}
                        onChange={(e) => handleStatusChange(ev, e.target.value)}
                        options={STATUSES.map((st) => ({
                          value: st,
                          label: st.charAt(0).toUpperCase() + st.slice(1)
                        }))}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => openSignupsModal(ev)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] lg:min-h-[36px] rounded-xl lg:rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-[#0F172A] text-xs font-semibold cursor-pointer transition-colors duration-150"
                    >
                      <Users className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Signups
                    </button>
                    <Link
                      to={`${rolePrefix}/events/${ev.id}/live`}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] lg:min-h-[36px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold transition-colors duration-150"
                    >
                      <QrCode className="w-4 h-4" strokeWidth={1.5} /> Live &amp; Attendance
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(ev)}
                      aria-label={`Edit ${ev.title}`}
                      className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-xl lg:rounded-lg border border-[#CBD5E1] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      title="Edit"
                    >
                      <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ev)}
                      aria-label={`Delete ${ev.title}`}
                      className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-xl lg:rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer transition-colors duration-150"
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
      <GlassModal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editingId ? 'Edit Event' : 'Create New NSS Event'}
        size="lg"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="nss-event-form"
              className="px-5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {editingId ? 'Save Event' : 'Create Event'}
            </button>
          </div>
        }
      >
        <form id="nss-event-form" onSubmit={handleSaveEvent} className="space-y-4 text-sm">
              <FloatingInput
                id="ev_title"
                name="title"
                type="text"
                label="Event Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />

              <ModernTextarea
                id="ev_desc"
                name="description"
                label="Description"
                hint="Optional"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Brief details about this NSS activity or camp..."
              />

              <ModernDatePicker
                id="ev_date"
                name="event_date"
                label="Event Date"
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                minDate="2020-01-01"
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FloatingInput
                  id="ev_start"
                  name="start_time"
                  type="time"
                  label="Start Time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  required
                />
                <FloatingInput
                  id="ev_end"
                  name="end_time"
                  type="time"
                  label="End Time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                  required
                />
              </div>

              <FloatingInput
                id="ev_venue"
                name="venue"
                type="text"
                label="Venue"
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                icon={MapPin}
                required
              />

              {/* Geo-Fenced Smart Attendance Config */}
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#172033]">
                      <ShieldCheck className="w-4 h-4 text-[#991B1B]" strokeWidth={1.75} />
                      <span>Geo-Fenced Smart Attendance (Anti-Proxy)</span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      Verify volunteers are physically within range of this venue when scanning QR or entering the 6-digit code.
                    </p>
                  </div>
                  <ModernCheckbox
                    id="ev_geofence_enabled"
                    name="geofence_enabled"
                    variant="switch"
                    ariaLabel="Enable Geo-Fenced Smart Attendance"
                    checked={Boolean(form.geofence_enabled)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        geofence_enabled: Boolean(e.target.checked)
                      }))
                    }
                  />
                </div>

                {form.geofence_enabled && (
                  <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUseMyLocation}
                        disabled={locatingVenue}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] rounded-xl bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {locatingVenue ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LocateFixed className="w-3.5 h-3.5" strokeWidth={1.75} />
                        )}
                        {locatingVenue ? 'Getting GPS...' : 'Use My Current Location'}
                      </button>

                      {venueGpsAccuracy !== null && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold tabular-nums">
                          GPS accuracy &plusmn;{venueGpsAccuracy}m
                        </span>
                      )}

                      {form.venue_lat !== '' &&
                        form.venue_lng !== '' &&
                        Number.isFinite(Number(form.venue_lat)) &&
                        Number.isFinite(Number(form.venue_lng)) && (
                          <a
                            href={`https://www.google.com/maps?q=${encodeURIComponent(
                              `${form.venue_lat},${form.venue_lng}`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#172033] text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" /> Verify on Maps
                          </a>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FloatingInput
                        id="ev_venue_lat"
                        name="venue_lat"
                        type="number"
                        step="any"
                        label="Venue Latitude"
                        placeholder="e.g. 12.015500"
                        value={form.venue_lat}
                        onChange={(e) => setForm({ ...form, venue_lat: e.target.value })}
                        required={Boolean(form.geofence_enabled)}
                      />
                      <FloatingInput
                        id="ev_venue_lng"
                        name="venue_lng"
                        type="number"
                        step="any"
                        label="Venue Longitude"
                        placeholder="e.g. 79.855500"
                        value={form.venue_lng}
                        onChange={(e) => setForm({ ...form, venue_lng: e.target.value })}
                        required={Boolean(form.geofence_enabled)}
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel label="Allowed Check-In Radius (meters)" />
                        <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                          30m &ndash; 5000m
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {GEOFENCE_RADIUS_PRESETS.map((preset) => {
                          const active = String(form.geofence_radius_m) === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setForm({ ...form, geofence_radius_m: preset })}
                              className={`px-3 min-h-[34px] rounded-full text-xs font-semibold tabular-nums transition-colors cursor-pointer border ${
                                active
                                  ? 'bg-[#991B1B] text-white border-[#991B1B]'
                                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#991B1B]/40 hover:text-[#172033]'
                              }`}
                            >
                              {preset}m
                            </button>
                          );
                        })}
                        <div className="w-28">
                          <input
                            id="ev_geofence_radius_m"
                            name="geofence_radius_m"
                            type="number"
                            min={30}
                            max={5000}
                            value={form.geofence_radius_m}
                            onChange={(e) => setForm({ ...form, geofence_radius_m: e.target.value })}
                            aria-label="Custom radius in meters"
                            className="w-full min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-mono font-semibold text-[#172033] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-3">
                <div>
                  <FieldLabel label="Sign-Up Opening Schedule (IST)" />
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Events automatically move to Live at Start Time and Closed at End Time (Asia/Kolkata IST).
                  </p>
                </div>
                <ChoiceGroup
                  name="schedule_mode"
                  variant="segmented"
                  columns={2}
                  value={form.schedule_mode}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      schedule_mode: e.target.value,
                      status:
                        e.target.value === 'scheduled'
                          ? 'scheduled'
                          : prev.status === 'scheduled'
                          ? 'open'
                          : prev.status
                    }))
                  }
                  options={[
                    { value: 'immediate', label: 'Open Immediately / Manual' },
                    { value: 'scheduled', label: 'Schedule Auto-Open Time' }
                  ]}
                />

                {form.schedule_mode === 'scheduled' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <ModernDatePicker
                      id="ev_open_date"
                      name="open_date"
                      label="Sign-Up Opening Date"
                      value={form.open_date}
                      onChange={(e) => setForm({ ...form, open_date: e.target.value })}
                      minDate="2020-01-01"
                      required
                    />
                    <FloatingInput
                      id="ev_open_time"
                      name="open_time"
                      type="time"
                      label="Sign-Up Opening Time (IST)"
                      value={form.open_time}
                      onChange={(e) => setForm({ ...form, open_time: e.target.value })}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {isAdmin && (
                  <ModernSelect
                    id="ev_unit"
                    name="unit_number"
                    label="Target Unit"
                    value={form.unit_number}
                    onChange={(e) => setForm({ ...form, unit_number: e.target.value })}
                    options={[
                      { value: '', label: 'All Units' },
                      ...UNITS.map((u) => ({ value: u, label: u }))
                    ]}
                  />
                )}
                <ModernSelect
                  id="ev_status"
                  name="status"
                  label="Event Status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  options={STATUSES.map((s) => ({
                    value: s,
                    label: s.charAt(0).toUpperCase() + s.slice(1)
                  }))}
                />
              </div>

            </form>
      </GlassModal>

      {/* Signups Management Modal */}
      <GlassModal
        open={Boolean(signupsModalEvent)}
        onClose={() => setSignupsModalEvent(null)}
        title={signupsModalEvent ? `Signups \u2014 ${signupsModalEvent.title}` : 'Signups'}
        subtitle={`${signups.length} volunteer signups`}
        size="3xl"
      >
        {selectedSignupIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-slate-50/90 p-2.5 rounded-xl border border-slate-200">
            <span className="text-xs font-bold">{selectedSignupIds.length} selected:</span>
            <button
              type="button"
              onClick={() => handleBulkSignupDecision('approved')}
              className="px-3 min-h-[44px] lg:min-h-[32px] rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              Bulk Approve
            </button>
            <button
              type="button"
              onClick={() => handleBulkSignupDecision('rejected')}
              className="px-3 min-h-[44px] lg:min-h-[32px] rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              Bulk Reject
            </button>
          </div>
        )}

        {/* Mobile Signups Cards (<768px) */}
        <div className="md:hidden space-y-2.5">
          {signups.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-sm">No signups yet.</div>
          ) : (
            <>
              <div className="flex items-center justify-between px-1 pb-1">
                <ModernCheckbox
                  ariaLabel="Select all signups mobile"
                  label="Select all"
                  checked={signups.length > 0 && selectedSignupIds.length === signups.length}
                  onChange={() =>
                    setSelectedSignupIds(
                      selectedSignupIds.length === signups.length
                        ? []
                        : signups.map((s) => s.id)
                    )
                  }
                />
              </div>
              {signups.map((s) => (
                <div
                  key={`mob-${s.id}`}
                  className="rounded-xl border border-[#E2E8F0] bg-white/90 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ModernCheckbox
                        ariaLabel={`Select ${s.volunteer_name}`}
                        checked={selectedSignupIds.includes(s.id)}
                        onChange={() =>
                          setSelectedSignupIds((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((x) => x !== s.id)
                              : [...prev, s.id]
                          )
                        }
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {s.volunteer_name}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {s.reg_code} &bull; {s.volunteer_email}
                        </div>
                        <div className="text-xs text-[#64748B] mt-0.5">
                          <span className="font-bold text-[#0F1F5C]">{s.unit_number}</span> &bull;{' '}
                          {s.department}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                        s.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.status === 'rejected'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    {s.status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleSignupDecision(s.id, 'approved')}
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {s.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleSignupDecision(s.id, 'rejected')}
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Desktop Signups Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                <th className="py-2 px-3">
                  <ModernCheckbox
                    ariaLabel="Select all signups"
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
                      <ModernCheckbox
                        ariaLabel={`Select ${s.volunteer_name}`}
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
      </GlassModal>

      <ConfirmationModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={executeDelete}
        loading={deleting}
        variant="danger"
        title="Delete NSS Event Record?"
        description="Deleting this event permanently removes the schedule along with all linked volunteer sign-ups."
        confirmLabel="Delete Event"
        details={
          deleteTarget ? (
            <div>
              <strong className="text-[#172033]">{deleteTarget.title}</strong> ({deleteTarget.event_date}) &middot;{' '}
              <span className="font-mono">{deleteTarget.unit_number || 'ALL UNITS'}</span>
            </div>
          ) : null
        }
      />
    </div>
  );
}
