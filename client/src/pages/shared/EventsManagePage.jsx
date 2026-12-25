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
import EventRow from '../../components/events/EventRow';
import SignupsModal from '../../components/events/SignupsModal';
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
import { Button } from '@/components/ui/button';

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
  is_special: false,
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

  useAutoRefresh(
    async () => {
      await loadEvents({ silent: true });
      if (signupsModalEvent?.id) {
        try {
          const res = await api.get(`/events/${signupsModalEvent.id}/signups`, { background: true });
          setSignups(res.data?.signups || []);
        } catch {}
      }
    },
    { enabled: !showModal && !deleting }
  );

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
      is_special: Boolean(ev.is_special),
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
        is_special: Boolean(form.is_special),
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
      await loadEvents({ silent: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update signup.');
    }
  };

  const handleBulkSignupDecision = async (ids, status) => {
    if (!ids || ids.length === 0) return;
    try {
      await api.post(`/events/${signupsModalEvent.id}/signups/bulk`, {
        signupIds: ids,
        status
      });
      const res = await api.get(`/events/${signupsModalEvent.id}/signups`);
      setSignups(res.data?.signups || []);
      await loadEvents({ silent: true });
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
          <Button type="button" variant="primary" size="md" onClick={openCreateModal} className="gap-2">
            <Plus className="w-4 h-4" strokeWidth={1.5} /> Create Event
          </Button>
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

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
          <button
            type="button"
            onClick={() => setStatusFilter('')}
            className={`px-3.5 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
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
              className={`px-3.5 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap capitalize transition-all cursor-pointer ${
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
          <span className="text-[13px] font-medium text-[#64748B] tabular-nums whitespace-nowrap">
            Showing {filteredEvents.length} event{filteredEvents.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {loading ? (
          <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
            <TableSkeleton rows={4} columns={4} />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]">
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
            <EventRow
              key={ev.id}
              event={ev}
              statuses={STATUSES}
              rolePrefix={rolePrefix}
              onStatusChange={handleStatusChange}
              onOpenSignups={openSignupsModal}
              onEdit={openEditModal}
              onDelete={handleDelete}
            />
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
            <Button type="button" variant="secondary" size="md" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" form="nss-event-form">
              {editingId ? 'Save Event' : 'Create Event'}
            </Button>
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
                    <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#172033]">
                      <ShieldCheck className="w-4 h-4 text-[#991B1B]" strokeWidth={1.75} />
                      <span>Geo-Fenced Smart Attendance (Anti-Proxy)</span>
                    </div>
                    <p className="text-[13px] font-medium text-[#64748B]">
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
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleUseMyLocation}
                        loading={locatingVenue}
                        className="gap-1.5"
                      >
                        {!locatingVenue && <LocateFixed className="w-3.5 h-3.5" strokeWidth={1.75} />}
                        {locatingVenue ? 'Getting GPS...' : 'Use My Current Location'}
                      </Button>

                      {venueGpsAccuracy !== null && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium tabular-nums">
                          GPS accuracy &plusmn;{venueGpsAccuracy}m
                        </span>
                      )}

                      {form.venue_lat !== '' &&
                        form.venue_lng !== '' &&
                        Number.isFinite(Number(form.venue_lat)) &&
                        Number.isFinite(Number(form.venue_lng)) && (
                          <Button asChild variant="secondary" size="sm" className="gap-1">
                            <a
                              href={`https://www.google.com/maps?q=${encodeURIComponent(
                                `${form.venue_lat},${form.venue_lng}`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" /> Verify on Maps
                            </a>
                          </Button>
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
                        <span className="text-[13px] font-medium text-[#64748B] tabular-nums">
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
                              className={`px-3 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap tabular-nums transition-colors cursor-pointer border ${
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
                            className="w-full min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-[16px] sm:text-[15px] font-normal text-[#172033] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#991B1B]/20 focus:border-[#991B1B]"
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
                  <p className="text-[13px] font-medium text-[#64748B] mt-0.5">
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

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <ModernCheckbox
                  id="ev_is_special"
                  name="is_special"
                  checked={Boolean(form.is_special)}
                  onChange={(e) => setForm((prev) => ({ ...prev, is_special: e.target.checked }))}
                  label="Special programme"
                  description="Counts toward attended count when present, without adding to total conducted sessions or marking absentees."
                />
              </div>

            </form>
      </GlassModal>

      {/* Signups Management Modal */}
      <SignupsModal
        open={Boolean(signupsModalEvent)}
        title={signupsModalEvent ? `Signups — ${signupsModalEvent.title}` : 'Signups'}
        signups={signups.map((s) => ({
          id: s.id,
          name: s.volunteer_name,
          code: s.reg_code,
          email: s.volunteer_email,
          unit: s.unit_number,
          department: s.department,
          status: s.status
        }))}
        onApprove={(id) => handleSignupDecision(id, 'approved')}
        onReject={(id) => handleSignupDecision(id, 'rejected')}
        onBulkApprove={(ids) => handleBulkSignupDecision(ids, 'approved')}
        onBulkReject={(ids) => handleBulkSignupDecision(ids, 'rejected')}
        onClose={() => setSignupsModalEvent(null)}
      />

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
              <span>{deleteTarget.unit_number || 'ALL UNITS'}</span>
            </div>
          ) : null
        }
      />
    </div>
  );
}
