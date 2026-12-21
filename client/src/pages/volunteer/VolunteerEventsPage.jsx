import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Clock,
  Compass,
  Loader2,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import FloatingInput from '../../components/ui/FloatingInput';
import NoSearchResults from '../../components/ui/NoSearchResults';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';
import TableSkeleton from '../../components/ui/TableSkeleton';

const FILTER_TABS = [
  { id: 'all', label: 'All Events' },
  { id: 'open', label: 'Open to Join' },
  { id: 'live', label: 'Live Now' },
  { id: 'mine', label: 'My Sign-Ups' }
];

export default function VolunteerEventsPage() {
  const [events, setEvents] = useState([]);
  const [recommendedIds, setRecommendedIds] = useState(new Map());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState('all');
  const [signingUpId, setSigningUpId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadEvents = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/volunteer/events', { background: silent });
      setEvents(res.data?.events || []);
      try {
        const recRes = await api.get('/volunteer/recommendations', { background: silent });
        const m = new Map();
        for (const r of recRes.data?.recommendations || []) {
          m.set(r.id, r.reasons || []);
        }
        setRecommendedIds(m);
      } catch (e) {}
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load events.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useAutoRefresh(() => loadEvents({ silent: true }), { enabled: !signingUpId && !cancelling });

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (filterTab === 'open' && ev.status !== 'open') return false;
      if (filterTab === 'live' && ev.status !== 'live') return false;
      if (filterTab === 'mine' && !ev.signup_id) return false;
      if (!q) return true;
      return (
        String(ev.title || '').toLowerCase().includes(q) ||
        String(ev.venue || '').toLowerCase().includes(q) ||
        String(ev.unit_number || 'ALL UNITS').toLowerCase().includes(q)
      );
    });
  }, [events, filterTab, searchQuery]);

  const handleSignup = async (ev) => {
    setError('');
    setNotice('');
    setSigningUpId(ev.id);
    try {
      const res = await api.post(`/volunteer/events/${ev.id}/signup`);
      const msg = res.data?.message || 'Signed up successfully.';
      setNotice(msg);
      notify.success(msg);
      await loadEvents();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to sign up.';
      setError(msg);
      notify.error(msg);
    } finally {
      setSigningUpId(null);
    }
  };

  const executeCancel = async () => {
    if (!cancelTarget) return;
    setError('');
    setNotice('');
    setCancelling(true);
    try {
      await api.delete(`/volunteer/events/${cancelTarget.id}/signup`);
      const msg = `Cancelled sign-up for "${cancelTarget.title}".`;
      setNotice(msg);
      notify.info(msg);
      setCancelTarget(null);
      await loadEvents();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to cancel sign-up.';
      setError(msg);
      notify.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: `${events.length} Available Events` },
          ...(events.some((e) => e.status === 'live')
            ? [{ label: `${events.filter((e) => e.status === 'live').length} Live Now`, tone: 'success', dot: true }]
            : [])
        ]}
        title="NSS Events & Sign Up"
        subtitle="Browse scheduled activities for your NSS unit and university-wide programmes to register your participation."
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Search & Quick Status Filters */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F1F5F9]">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`px-3.5 min-h-[36px] rounded-full text-xs font-semibold transition-all cursor-pointer ${
                filterTab === t.id
                  ? 'bg-[#172033] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#172033]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="w-full md:w-72">
          <FloatingInput
            id="vol_event_search"
            name="searchQuery"
            type="text"
            label="Search Events"
            placeholder="Title, venue, or unit..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={Search}
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
          <TableSkeleton rows={4} columns={3} />
        </div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <EmptyState
            icon={CalendarDays}
            title="No Upcoming Events Available"
            description="No upcoming events are open for your unit right now. Check back soon."
          />
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <NoSearchResults
            title="No Matching Events"
            description="No NSS events match your current search or tab filter."
            onReset={() => {
              setSearchQuery('');
              setFilterTab('all');
            }}
            resetLabel="Show All Events"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEvents.map((ev) => {
            const reasons = recommendedIds.get(ev.id);
            const isSigning = signingUpId === ev.id;
            return (
              <div
                key={ev.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-semibold">
                        {ev.unit_number || 'ALL UNITS'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                          ev.status === 'scheduled'
                            ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                            : ev.status === 'live'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    {ev.signup_status && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                          ev.signup_status === 'approved'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : ev.signup_status === 'rejected'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        Signup: {ev.signup_status}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-[#0F172A]">{ev.title}</h2>
                  {ev.description && (
                    <p className="text-sm text-[#475569] mt-1">{ev.description}</p>
                  )}

                  {reasons && reasons.length > 0 && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1F5C] bg-[#EEF2FF] border border-[#0F1F5C]/15 rounded-lg px-2.5 py-1">
                      <Compass className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                      <span>Recommended: {reasons.join(' · ')}</span>
                    </div>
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
                          Geo-Fenced &middot; {ev.geofence_radius_m || 150}m
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  {ev.status === 'scheduled' && ev.signup_opening_display ? (
                    <span className="text-xs font-medium text-[#2563EB]">
                      Sign-ups open automatically: {ev.signup_opening_display}
                    </span>
                  ) : (
                    <span />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                  {ev.status === 'live' && ev.signup_status === 'approved' && !ev.attendance_id && (
                    <Link
                      to="/volunteer/checkin"
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                    >
                      <QrCode className="w-4 h-4" strokeWidth={1.75} /> Go to QR Check-In
                    </Link>
                  )}
                  {ev.attendance_id && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                      Checked In
                    </span>
                  )}
                  {!ev.signup_id && (ev.status === 'open' || ev.status === 'live') && (
                    <button
                      type="button"
                      disabled={isSigning}
                      onClick={() => handleSignup(ev)}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                    >
                      {isSigning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {isSigning ? 'Signing Up...' : 'Sign Up for Event'}
                    </button>
                  )}
                  {ev.signup_id && ['open', 'draft', 'scheduled'].includes(ev.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(ev)}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer transition-colors duration-150"
                    >
                      <XCircle className="w-4 h-4" strokeWidth={1.5} /> Cancel Sign-up
                    </button>
                  )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmationModal
        open={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        onConfirm={executeCancel}
        loading={cancelling}
        variant="warning"
        title="Cancel Event Sign-Up?"
        description="Your registration slot for this NSS event will be withdrawn."
        confirmLabel="Cancel Sign-Up"
        details={
          cancelTarget ? (
            <div>
              <strong className="text-[#172033]">{cancelTarget.title}</strong> ({cancelTarget.event_date})
            </div>
          ) : null
        }
      />
    </div>
  );
}
