import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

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
      <div className="border-b border-[#111827]/10 pb-5">
        <h1 className="text-2xl font-semibold text-[#111827]">NSS Events &amp; Sign Up</h1>
        <p className="text-sm text-[#4B5565] mt-1">
          Browse events for your unit and university-wide NSS activities
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.5} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-[#6B7487]">Loading events</div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#111827]/10 p-10 text-center text-sm text-[#6B7487]">
          No upcoming events available for your unit right now
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const reasons = recommendedIds.get(ev.id);
            return (
              <div
                key={ev.id}
                className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#ECEFF4] text-[#0F1F5C] font-mono text-xs font-medium">
                        {ev.unit_number || 'ALL UNITS'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F5F7FA] border border-[#111827]/10 text-[#4B5565] text-xs font-medium capitalize">
                        {ev.status}
                      </span>
                    </div>
                    {ev.signup_status && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                          ev.signup_status === 'approved'
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : ev.signup_status === 'rejected'
                            ? 'bg-red-50 border border-red-200 text-red-700'
                            : 'bg-amber-50 border border-amber-200 text-amber-800'
                        }`}
                      >
                        Signup: {ev.signup_status}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-[#111827]">{ev.title}</h2>
                  {ev.description && (
                    <p className="text-sm text-[#4B5565] mt-1">{ev.description}</p>
                  )}

                  {reasons && reasons.length > 0 && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#4B5565] bg-[#F5F7FA] border border-[#111827]/10 rounded-md px-2.5 py-1">
                      <Compass className="w-3.5 h-3.5 shrink-0 text-[#6B7487]" strokeWidth={1.5} />
                      <span>Recommended: {reasons.join(' · ')}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-[#4B5565] tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
                      <span>{ev.event_date}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
                      <span>
                        {ev.start_time} - {ev.end_time} ({ev.hours_credit} hrs)
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#6B7487]" strokeWidth={1.5} />
                      <span>{ev.venue}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#111827]/10 flex items-center justify-end gap-2">
                  {!ev.signup_id && ev.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleSignup(ev)}
                      className="px-4 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium cursor-pointer transition-colors duration-150"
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
