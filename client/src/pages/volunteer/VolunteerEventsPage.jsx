import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Sparkles,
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
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
          <CalendarDays className="w-6 h-6" /> NSS Events &amp; Sign Up
        </h1>
        <p className="text-sm text-slate-600">
          Browse events for your unit and university-wide NSS activities.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-slate-500">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
          No upcoming events available for your unit right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const reasons = recommendedIds.get(ev.id);
            return (
              <div
                key={ev.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0F1F5C] text-xs font-bold">
                        {ev.unit_number || 'ALL UNITS'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold uppercase">
                        {ev.status}
                      </span>
                    </div>
                    {ev.signup_status && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase ${
                          ev.signup_status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ev.signup_status === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Signup: {ev.signup_status}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-extrabold text-slate-900">{ev.title}</h2>
                  {ev.description && (
                    <p className="text-sm text-slate-600 mt-1">{ev.description}</p>
                  )}

                  {reasons && reasons.length > 0 && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Recommended: {reasons.join(' • ')}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <CalendarDays className="w-3.5 h-3.5 text-[#0F1F5C]" />
                      <span>{ev.event_date}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0F1F5C]" />
                      <span>
                        {ev.start_time} - {ev.end_time} ({ev.hours_credit} hrs)
                      </span>
                    </div>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-red-600" />
                      <span>{ev.venue}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  {!ev.signup_id && ev.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleSignup(ev)}
                      className="px-4 py-2 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-bold cursor-pointer"
                    >
                      Sign Up for Event
                    </button>
                  )}
                  {ev.signup_id && ['open', 'draft'].includes(ev.status) && (
                    <button
                      type="button"
                      onClick={() => handleCancel(ev)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel Sign-up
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
