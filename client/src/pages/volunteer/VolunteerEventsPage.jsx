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
import VolunteerEventRow from '../../components/events/VolunteerEventRow';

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
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`px-3.5 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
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
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <TableSkeleton rows={4} columns={3} />
        </div>
      ) : events.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]">
          <EmptyState
            icon={CalendarDays}
            title="No Upcoming Events Available"
            description="No upcoming events are open for your unit right now. Check back soon."
          />
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]">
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
        <div className="flex flex-col gap-3">
          {filteredEvents.map((ev) => (
            <VolunteerEventRow
              key={ev.id}
              event={ev}
              reasons={recommendedIds.get(ev.id)}
              isSigning={signingUpId === ev.id}
              onSignup={handleSignup}
              onCancel={setCancelTarget}
            />
          ))}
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
