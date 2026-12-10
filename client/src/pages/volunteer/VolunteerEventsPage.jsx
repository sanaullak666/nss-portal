import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Clock,
  Compass,
  MapPin,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';

export default function VolunteerEventsPage() {
  const [events, setEvents] = useState([]);
  const [recommendedIds, setRecommendedIds] = useState(new Map());
  const [loading, setLoading] = useState(true);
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

  useAutoRefresh(() => loadEvents({ silent: true }));

  const handleSignup = async (ev) => {
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/volunteer/events/${ev.id}/signup`);
      setNotice(res.data?.message || 'Signed up successfully.');
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to sign up.');
    }
  };

  const handleCancel = async (ev) => {
    setError('');
    setNotice('');
    try {
      await api.delete(`/volunteer/events/${ev.id}/signup`);
      setNotice(`Cancelled sign-up for "${ev.title}".`);
      await loadEvents();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to cancel sign-up.');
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

      {loading ? (
        <div className="py-10 text-center text-sm text-[#64748B]">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <EmptyState
            icon={CalendarDays}
            title="No Upcoming Events Available"
            description="No upcoming events are open for your unit right now. Check back soon."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const reasons = recommendedIds.get(ev.id);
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
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] text-xs font-semibold capitalize">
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
                        {ev.start_time} - {ev.end_time} ({ev.hours_credit} hrs)
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} />
                      <span>{ev.venue}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                  {!ev.signup_id && ev.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleSignup(ev)}
                      className="px-4 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
                    >
                      Sign Up for Event
                    </button>
                  )}
                  {ev.signup_id && ['open', 'draft'].includes(ev.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancel(ev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium cursor-pointer transition-colors duration-150"
                    >
                      <XCircle className="w-4 h-4" strokeWidth={1.5} /> Cancel Sign-up
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
