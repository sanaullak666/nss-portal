import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarDays, Clock, Megaphone, QrCode, Sparkles } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

export default function VolunteerDashboardPage() {
  const [data, setData] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(({ silent = false } = {}) => {
    return Promise.all([
      api
        .get('/dashboard/volunteer', { background: silent })
        .then((res) => setData(res.data))
        .catch(() => {})
        .finally(() => {
          if (!silent) setLoading(false);
        }),
      api
        .get('/volunteer/recommendations', { background: silent })
        .then((res) => setRecommendations(res.data?.recommendations || []))
        .catch(() => {})
    ]);
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useAutoRefresh(() => loadDashboard({ silent: true }));

  if (loading) {
    return <div className="py-16 text-center text-slate-500">Loading your NSS dashboard...</div>;
  }

  const vol = data?.volunteer || {};
  const requiredHours = data?.requiredHours || 120;
  const totalHours = vol.total_hours || 0;
  const pct = Math.min(100, Math.round((totalHours / requiredHours) * 100));

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
          NSS Volunteer &bull; {vol.unit_number} &bull; {vol.reg_code}
        </div>
        <h1 className="text-2xl font-extrabold mt-1">Welcome, {vol.name}</h1>
        <p className="text-xs sm:text-sm text-blue-100 mt-1">
          {vol.department} &bull; {vol.year_of_study}
        </p>
      </div>

      {/* Hours Progress Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0F1F5C]" /> NSS Service Hours Progress
            </div>
            <div className="text-2xl font-black text-[#0F1F5C] mt-1">
              {totalHours} / {requiredHours} Hours ({pct}%)
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/volunteer/checkin"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              <QrCode className="w-4 h-4" /> QR Check-in
            </Link>
            <Link
              to="/volunteer/certificates"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold"
            >
              <Award className="w-4 h-4" /> Certificates ({data?.certificates?.length || 0})
            </Link>
          </div>
        </div>
        <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0F1F5C] to-emerald-500 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Recommended Events (Phase 8 integration) */}
      {recommendations.length > 0 && (
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-amber-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Recommended Events for You
            </h2>
            <Link to="/volunteer/events" className="text-xs font-bold text-[#0F1F5C] hover:underline">
              Browse all events
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recommendations.slice(0, 3).map((ev) => (
              <div key={ev.id} className="bg-white rounded-xl border border-amber-200 p-3.5">
                <div className="font-bold text-slate-900 text-sm">{ev.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {ev.event_date} &bull; {ev.hours_credit} hrs
                </div>
                <div className="text-[11px] font-semibold text-amber-800 mt-2">
                  Why recommended: {ev.reasons?.join(' • ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Events */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-extrabold text-[#0F1F5C] text-sm flex items-center gap-2">
              <CalendarDays className="w-4 h-4" /> Upcoming Events
            </h2>
            <Link to="/volunteer/events" className="text-xs font-bold text-[#0F1F5C] hover:underline">
              View All
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.upcomingEvents || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No upcoming events.</div>
            ) : (
              data.upcomingEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-bold text-slate-900">{ev.title}</div>
                    <div className="text-xs text-slate-500">
                      {String(ev.event_date).slice(0, 10)} &bull; {ev.venue} ({ev.hours_credit} hrs)
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold uppercase">
                    {ev.signup_status || ev.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Announcements */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C] text-sm flex items-center gap-2">
            <Megaphone className="w-4 h-4" /> Announcements
          </div>
          <div className="divide-y divide-slate-100">
            {(data?.announcements || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No announcements yet.</div>
            ) : (
              data.announcements.map((a) => (
                <div key={a.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-900 text-sm">{a.title}</div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-[#0F1F5C]">
                      {a.unit_number || 'All Units'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-line">{a.body}</p>
                  <div className="text-[11px] text-slate-400">
                    {new Date(a.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C] text-sm">
          Recent Attendance History
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {(data?.attendanceHistory || []).length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No attendance history yet.</div>
          ) : (
            data.attendanceHistory.map((att) => (
              <div key={att.id} className="px-5 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">{att.title}</div>
                  <div className="text-xs text-slate-500">
                    {String(att.event_date).slice(0, 10)} &bull; {att.hours_credit} hrs ({att.method})
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    att.verified
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {att.verified ? 'Verified' : 'Pending'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
