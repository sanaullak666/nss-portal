import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarDays, Clock, Compass, Megaphone, QrCode } from 'lucide-react';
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
    return (
      <div className="py-16 text-center text-sm text-[#6B7487]">Loading your NSS dashboard</div>
    );
  }

  const vol = data?.volunteer || {};
  const requiredHours = data?.requiredHours || 120;
  const totalHours = vol.total_hours || 0;
  const pct = Math.min(100, Math.round((totalHours / requiredHours) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Volunteer Overview</h1>
          <p className="text-sm text-[#475569] mt-1">
            {vol.name} &middot; <span className="font-mono text-xs font-medium text-[#0F1F5C]">{vol.unit_number}</span>{' '}
            &middot; <span className="font-mono text-xs">{vol.reg_code}</span> &middot;{' '}
            {vol.department} ({vol.year_of_study})
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/volunteer/checkin"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold transition-colors duration-150"
          >
            <QrCode className="w-4 h-4" strokeWidth={1.5} /> QR Check-in
          </Link>
          <Link
            to="/volunteer/certificates"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] text-xs font-semibold transition-colors duration-150 tabular-nums"
          >
            <Award className="w-4 h-4 text-[#475569]" strokeWidth={1.5} /> Certificates (
            {data?.certificates?.length || 0})
          </Link>
        </div>
      </div>

      {/* Hours Progress Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#64748B] flex items-center gap-1.5">
              <Clock className="w-4 h-4" strokeWidth={1.5} /> NSS Service Hours Progress
            </div>
            <div className="text-2xl font-bold tabular-nums text-[#0F1F5C] mt-1">
              {totalHours} / {requiredHours} Hours{' '}
              <span className="text-sm font-mono text-[#64748B]">({pct}%)</span>
            </div>
          </div>
        </div>
        <div className="w-full h-3 rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              pct >= 100 ? 'bg-[#16A34A]' : 'bg-[#0F1F5C]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Recommended Events */}
      {recommendations.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Recommended Events
            </h2>
            <Link to="/volunteer/events" className="text-xs font-semibold text-[#0F1F5C] hover:underline">
              Browse all events
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recommendations.slice(0, 3).map((ev) => (
              <div key={ev.id} className="bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4">
                <div className="font-semibold text-[#0F172A] text-sm">{ev.title}</div>
                <div className="text-xs text-[#64748B] tabular-nums mt-0.5">
                  {ev.event_date} &middot; {ev.hours_credit} hrs
                </div>
                <div className="text-xs text-[#475569] mt-2">
                  {ev.reasons?.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Events */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-semibold text-[#0F172A] text-base flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Upcoming Events
            </h2>
            <Link to="/volunteer/events" className="text-xs font-semibold text-[#0F1F5C] hover:underline">
              View All
            </Link>
          </div>
          <div className="divide-y divide-[#111827]/8">
            {(data?.upcomingEvents || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7487]">No upcoming events</div>
            ) : (
              data.upcomingEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-medium text-[#111827]">{ev.title}</div>
                    <div className="text-xs text-[#6B7487] tabular-nums">
                      {String(ev.event_date).slice(0, 10)} &middot; {ev.venue} ({ev.hours_credit} hrs)
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#ECEFF4] text-[#4B5565] text-xs font-medium capitalize">
                    {ev.signup_status || ev.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Announcements */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Announcements
          </div>
          <div className="divide-y divide-[#111827]/8">
            {(data?.announcements || []).length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7487]">No announcements yet</div>
            ) : (
              data.announcements.map((a) => (
                <div key={a.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-[#111827] text-sm">{a.title}</div>
                    <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-md bg-[#ECEFF4] text-[#0F1F5C]">
                      {a.unit_number || 'All Units'}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5565] whitespace-pre-line">{a.body}</p>
                  <div className="text-xs text-[#6B7487] tabular-nums">
                    {new Date(a.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base">
          Recent Attendance History
        </div>
        <div className="divide-y divide-[#111827]/8 text-sm">
          {(data?.attendanceHistory || []).length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6B7487]">No attendance history yet</div>
          ) : (
            data.attendanceHistory.map((att) => (
              <div key={att.id} className="px-5 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-[#111827]">{att.title}</div>
                  <div className="text-xs text-[#6B7487] tabular-nums">
                    {String(att.event_date).slice(0, 10)} &middot; {att.hours_credit} hrs ({att.method})
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                    att.verified
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border border-amber-200 text-amber-800'
                  }`}
                >
                  {att.verified ? 'Verified' : 'Unverified'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
