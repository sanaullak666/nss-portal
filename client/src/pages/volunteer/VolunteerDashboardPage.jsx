import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarDays, CheckCircle2, Clock, Compass, FileCheck2, Megaphone, QrCode, Send } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';
import EmptyState from '../../components/ui/EmptyState';

export default function VolunteerDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applyingWindowId, setApplyingWindowId] = useState(null);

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
    return <DashboardSkeleton variant="volunteer" />;
  }

  const vol = data?.volunteer || {};
  const requiredHours = data?.requiredHours || 120;
  const totalHours = vol.total_hours || 0;
  const pct = Math.min(100, Math.round((totalHours / requiredHours) * 100));

  const openOdWindows = data?.odSummary?.eligibleOpenWindows || [];
  const submittedOdApps = data?.odSummary?.myApplications || [];

  const handleQuickOdApply = async (winId) => {
    setApplyingWindowId(winId);
    try {
      const res = await api.post(`/od/volunteer/windows/${winId}/apply`, {});
      toast.success(
        res.data?.message || 'OD application submitted successfully.',
        'OD Application Submitted'
      );
      await loadDashboard({ silent: true });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Unable to submit OD application.', 'Apply Failed');
    } finally {
      setApplyingWindowId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          ...(vol.unit_number ? [{ label: vol.unit_number }] : []),
          ...(vol.reg_code ? [{ label: vol.reg_code }] : []),
          { label: `${totalHours} / ${requiredHours} Hrs`, tone: pct >= 100 ? 'success' : 'neutral' }
        ]}
        title={`Welcome, ${vol.name || 'NSS Volunteer'}`}
        subtitle={
          vol.department
            ? `${vol.department}${vol.year_of_study ? ` (${vol.year_of_study})` : ''} · Track verified service hours, live events, and certificates.`
            : 'Track verified service hours, live events, and certificates.'
        }
        actions={
          <>
            <Link
              to="/volunteer/checkin"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold transition-colors duration-150"
            >
              <QrCode className="w-4 h-4" strokeWidth={1.5} /> QR Check-in
            </Link>
            <Link
              to="/volunteer/certificates"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold transition-colors duration-150 tabular-nums"
            >
              <Award className="w-4 h-4" strokeWidth={1.5} /> Certificates (
              {data?.certificates?.length || 0})
            </Link>
          </>
        }
      />

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Verified Service Hours"
          value={`${totalHours} hrs`}
          subtext={`Target: ${requiredHours} hours (${pct}%)`}
          icon={Clock}
          tone={pct >= 100 ? 'emerald' : 'navy'}
        />
        <StatCard
          label="Upcoming Unit Events"
          value={(data?.upcomingEvents || []).length}
          subtext="Scheduled & live events"
          icon={CalendarDays}
          tone="navy"
        />
        <StatCard
          label="Certificates Earned"
          value={(data?.certificates || []).length}
          subtext="Event & completion records"
          icon={Award}
          tone="emerald"
        />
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
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.upcomingEvents || []).length === 0 ? (
              <EmptyState icon={CalendarDays} title="No Upcoming Events" description="Check Events & Sign Up later for upcoming activities." />
            ) : (
              data.upcomingEvents.map((ev) => (
                <div key={ev.id} className="px-6 py-3.5 flex items-center justify-between gap-2 text-sm hover:bg-[#F8FAFC] transition-colors">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] truncate">{ev.title}</div>
                    <div className="text-xs text-[#64748B] tabular-nums">
                      {String(ev.event_date).slice(0, 10)} &middot; {ev.venue} ({ev.hours_credit} hrs)
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold capitalize shrink-0">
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
          <div className="divide-y divide-[#E2E8F0]">
            {(data?.announcements || []).length === 0 ? (
              <EmptyState icon={Megaphone} title="No Announcements Yet" description="Updates from your Programme Officer will appear here." />
            ) : (
              data.announcements.map((a) => (
                <div key={a.id} className="px-6 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[#0F172A] text-sm">{a.title}</div>
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] shrink-0">
                      {a.unit_number || 'All Units'}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] whitespace-pre-line">{a.body}</p>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {new Date(a.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* On-Duty (OD) Section */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-[#172033] text-base flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#991B1B]" strokeWidth={1.6} /> On-Duty (OD) Applications
          </h2>
          <Link to="/volunteer/od" className="text-xs font-semibold text-[#991B1B] hover:underline">
            Open OD Portal &amp; History ({submittedOdApps.length}) &rarr;
          </Link>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {openOdWindows.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No Open Eligible OD Windows"
              description={
                submittedOdApps.length > 0
                  ? `You have ${submittedOdApps.length} submitted OD application${submittedOdApps.length === 1 ? '' : 's'} tracked in your OD Portal.`
                  : 'Published open OD windows for events where your attendance is marked PRESENT will appear here.'
              }
            />
          ) : (
            openOdWindows.map((item) => (
              <div
                key={item.window_id}
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold text-sm text-[#172033]">{item.event_title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    Event Date: {item.event_date} &middot; Deadline:{' '}
                    <span className="font-medium text-[#991B1B]">{item.closing_display}</span>
                  </div>
                </div>

                {item.application ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold capitalize border shrink-0 ${
                      item.application.status === 'approved'
                        ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                        : item.application.status === 'rejected'
                        ? 'bg-red-50 border-red-200 text-[#DC2626]'
                        : 'bg-amber-50 border-amber-200 text-[#D97706]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Status: {item.application.status}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={applyingWindowId === item.window_id}
                    onClick={() => handleQuickOdApply(item.window_id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {applyingWindowId === item.window_id ? 'Applying...' : 'Apply for OD'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base">
          Recent Attendance History
        </div>
        <div className="divide-y divide-[#E2E8F0] text-sm">
          {(data?.attendanceHistory || []).length === 0 ? (
            <EmptyState icon={QrCode} title="No Attendance History Yet" description="Check in at approved live events to log verified service hours." />
          ) : (
            data.attendanceHistory.map((att) => (
              <div key={att.id} className="px-6 py-3.5 flex items-center justify-between gap-2 hover:bg-[#F8FAFC] transition-colors">
                <div>
                  <div className="font-semibold text-[#0F172A]">{att.title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {String(att.event_date).slice(0, 10)} &middot; {att.hours_credit} hrs ({att.method})
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    att.verified
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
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
