import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileCheck2,
  Megaphone,
  Percent,
  QrCode,
  RotateCcw,
  Send,
  TrendingUp,
  UserCircle,
  XCircle
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import { CircularGauge, getAttendanceTone } from '../../components/AttendanceReportSection';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';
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
  const [attFilters, setAttFilters] = useState({
    academicYear: '',
    startDate: '',
    endDate: ''
  });

  const loadDashboard = useCallback(
    ({ silent = false, filters = attFilters } = {}) => {
      return Promise.all([
        api
          .get('/dashboard/volunteer', {
            params: {
              academicYear: filters.academicYear || undefined,
              startDate: filters.startDate || undefined,
              endDate: filters.endDate || undefined
            },
            background: silent
          })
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
    },
    [attFilters]
  );

  useEffect(() => {
    loadDashboard({ filters: attFilters });
  }, [loadDashboard, attFilters]);

  useAutoRefresh(() => loadDashboard({ silent: true, filters: attFilters }));

  if (loading) {
    return <DashboardSkeleton variant="volunteer" />;
  }

  const vol = data?.volunteer || {};

  const attReport = data?.attendanceReport || {
    totalEvents: 0,
    attendedEvents: 0,
    missedEvents: 0,
    notMarkedEvents: 0,
    attendancePercentage: 0,
    hasAttendanceData: false,
    eventHistory: [],
    attendanceTrend: [],
    academicYearBreakdown: [],
    availableAcademicYears: []
  };
  const attTone = getAttendanceTone(attReport.attendancePercentage, attReport.hasAttendanceData);
  const hasAttFilters = Boolean(
    attFilters.academicYear || attFilters.startDate || attFilters.endDate
  );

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
          {
            label: attReport.hasAttendanceData
              ? `${attReport.attendancePercentage}% Attendance`
              : 'Attendance: No Data',
            tone:
              attReport.hasAttendanceData && attReport.attendancePercentage >= 75
                ? 'success'
                : 'neutral'
          }
        ]}
        title={`Welcome, ${vol.name || 'NSS Volunteer'}`}
        subtitle={
          vol.department
            ? `${vol.department}${vol.year_of_study ? ` (${vol.year_of_study})` : ''} · Track event attendance percentage, live events, OD applications, and certificates.`
            : 'Track event attendance percentage, live events, OD applications, and certificates.'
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

      {/* Quick Volunteer Actions */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
          Quick Actions
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { to: '/volunteer/events', label: 'Browse Events', icon: CalendarDays, tone: 'bg-[#EEF2FF] text-[#0F1F5C]' },
            { to: '/volunteer/checkin', label: 'QR Check-In', icon: QrCode, tone: 'bg-emerald-50 text-[#15803D]' },
            { to: '/volunteer/attendance-report', label: 'Attendance Report', icon: ClipboardCheck, tone: 'bg-[#FEF2F2] text-[#991B1B]' },
            { to: '/volunteer/od', label: 'On-Duty (OD)', icon: FileCheck2, tone: 'bg-sky-50 text-sky-700' },
            { to: '/volunteer/certificates', label: 'My Certificates', icon: Award, tone: 'bg-amber-50 text-amber-700' },
            { to: '/volunteer/profile', label: 'My Profile', icon: UserCircle, tone: 'bg-slate-100 text-[#172033]' }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#0F1F5C]/30 transition-all min-h-[48px]"
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.tone}`}>
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <span className="text-xs font-semibold text-[#172033] leading-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 4 Primary Percentage Attendance KPI Cards (Stats First) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Events Conducted"
          value={attReport.totalEvents}
          subtext="Finalized eligible unit events"
          icon={CalendarDays}
          tone="navy"
        />
        <StatCard
          label="Events Attended"
          value={attReport.attendedEvents}
          subtext="Marked PRESENT"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Events Missed"
          value={attReport.missedEvents}
          subtext="Finalized ABSENT"
          icon={XCircle}
          tone="crimson"
        />
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#64748B]">Overall Attendance</div>
            <div className={`text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 ${attTone.text}`}>
              {attReport.hasAttendanceData ? `${attReport.attendancePercentage}%` : 'No data'}
            </div>
            <div className="text-xs text-[#64748B] mt-1 tabular-nums">
              {attReport.attendedEvents} / {attReport.totalEvents} events
            </div>
          </div>
          <CircularGauge
            percentage={attReport.attendancePercentage}
            hasData={attReport.hasAttendanceData}
            size={64}
          />
        </div>
      </div>

      {/* Percentage Attendance Report Filters */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#991B1B]">
              <ClipboardCheck className="w-3.5 h-3.5" /> Filter Attendance History
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#172033]">
              Academic Year &amp; Date Range
            </h2>
          </div>
          {hasAttFilters && (
            <button
              type="button"
              onClick={() => setAttFilters({ academicYear: '', startDate: '', endDate: '' })}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#475569] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ModernSelect
            highlightActive
            value={attFilters.academicYear}
            onChange={(e) =>
              setAttFilters((prev) => ({ ...prev, academicYear: e.target.value }))
            }
            options={[
              { value: '', label: 'All Academic Years' },
              ...(attReport.availableAcademicYears || []).map((ay) => ({
                value: ay,
                label: `Academic Year ${ay}`
              }))
            ]}
          />
          <ModernDatePicker
            id="vol_att_start"
            name="startDate"
            label="From Date (Optional)"
            minDate="2020-01-01"
            value={attFilters.startDate}
            onChange={(e) => setAttFilters((prev) => ({ ...prev, startDate: e.target.value }))}
          />
          <ModernDatePicker
            id="vol_att_end"
            name="endDate"
            label="To Date (Optional)"
            minDate="2020-01-01"
            value={attFilters.endDate}
            onChange={(e) => setAttFilters((prev) => ({ ...prev, endDate: e.target.value }))}
          />
        </div>
      </div>

      {/* Attendance Progress Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[#64748B] flex items-center gap-1.5">
            <Percent className="w-4 h-4 text-[#991B1B]" strokeWidth={1.6} /> Attendance Percentage Progress
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${attTone.bg} ${attTone.text} ${attTone.border}`}
          >
            {attTone.label}
          </span>
        </div>
        <div className="text-2xl font-bold tabular-nums text-[#172033]">
          {attReport.hasAttendanceData
            ? `${attReport.attendancePercentage}% (${attReport.attendedEvents} of ${attReport.totalEvents} finalized events attended)`
            : 'No attendance data yet'}
        </div>
        <div className="w-full h-3 rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${attTone.bar}`}
            style={{
              width: `${attReport.hasAttendanceData ? attReport.attendancePercentage : 0}%`
            }}
          />
        </div>
        {attReport.notMarkedEvents > 0 && (
          <div className="text-xs text-[#D97706]">
            {attReport.notMarkedEvents} open/unmarked event
            {attReport.notMarkedEvents === 1 ? '' : 's'} excluded until attendance is finalized.
          </div>
        )}
      </div>

      {/* Attendance Percentage Chart + Academic-Year-Wise Report */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#172033] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#991B1B]" /> Attendance Trend Chart
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Your attendance outcome across finalized events (100% = Present, 0% = Absent)
            </p>
          </div>
          <div className="h-56">
            {(attReport.attendanceTrend || []).length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="No Chart Data Yet"
                description="Your chronological attendance trend will appear after finalized events."
                className="h-full py-4"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attReport.attendanceTrend}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val, _name, item) => [
                      val === 100 ? 'Present (100%)' : 'Absent (0%)',
                      item.payload.title
                    ]}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.event_date || label
                    }
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="attendancePercentage"
                    name="Attendance Status %"
                    stroke="#0F1F5C"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#991B1B', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Academic-Year-Wise Attendance Report */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#172033] text-base">
            Academic-Year-Wise Attendance Report
          </div>
          {(attReport.academicYearBreakdown || []).length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No Academic Year Data"
              description="Yearly percentage breakdown appears once events are conducted."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Academic Year</th>
                    <th className="py-3 px-4 text-center">Events</th>
                    <th className="py-3 px-4 text-center">Attended</th>
                    <th className="py-3 px-4 text-center">Missed</th>
                    <th className="py-3 px-4 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {attReport.academicYearBreakdown.map((row) => {
                    const rowTone = getAttendanceTone(row.attendancePercentage, row.hasAttendanceData);
                    return (
                      <tr key={row.academicYear} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-[#0F1F5C]">
                          {row.academicYear}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums">
                          {row.totalEvents}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-[#15803D]">
                          {row.attended}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-[#DC2626]">
                          {row.missed}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${rowTone.bg} ${rowTone.text} ${rowTone.border}`}
                          >
                            {row.hasAttendanceData ? `${row.attendancePercentage}%` : 'No data'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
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

      {/* Event-Wise Attendance History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-[#0F172A] text-base">
            Event-Wise Attendance History ({(attReport.eventHistory || []).length})
          </div>
          <span className="text-xs text-[#64748B]">
            Present / Absent counts are based on finalized events only
          </span>
        </div>
        <div className="divide-y divide-[#E2E8F0] text-sm">
          {(attReport.eventHistory || []).length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No Attendance History Yet"
              description="Eligible unit events and your Present/Absent/Not Marked attendance records will appear here."
            />
          ) : (
            attReport.eventHistory.map((ev) => {
              const badge =
                ev.attendanceStatus === 'present'
                  ? { label: 'Present', cls: 'bg-emerald-50 border-emerald-200 text-[#15803D]' }
                  : ev.attendanceStatus === 'absent'
                  ? { label: 'Absent', cls: 'bg-red-50 border-red-200 text-[#DC2626]' }
                  : { label: 'Not Marked', cls: 'bg-amber-50 border-amber-200 text-[#D97706]' };
              return (
                <div
                  key={ev.event_id}
                  className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A]">{ev.title}</div>
                    <div className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                      {ev.event_date} &middot; {ev.unit_number || 'ALL UNITS'} &middot;{' '}
                      {ev.academicYear}
                      {ev.method ? ` · ${ev.method.toUpperCase()}` : ''}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
