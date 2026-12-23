import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Search,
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
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import { CircularGauge, getAttendanceTone } from '../../components/AttendanceReportSection';
import {
  BentoGreetingHeader,
  BentoHeroMetricCard,
  BentoMiniStatCard
} from '../../components/BentoDashboardBlocks';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';
import EmptyState from '../../components/ui/EmptyState';

export default function VolunteerDashboardPage() {
  const [data, setData] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [applyingWindowId, setApplyingWindowId] = useState(null);
  const [chartTab, setChartTab] = useState('trend');
  const [historySearch, setHistorySearch] = useState('');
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

  const filteredHistory = useMemo(() => {
    const list = attReport.eventHistory || [];
    const q = historySearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((ev) =>
      [ev.title, ev.unit_number, ev.event_date, ev.attendanceStatus]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [attReport.eventHistory, historySearch]);

  const handleQuickOdApply = async (winId) => {
    setApplyingWindowId(winId);
    try {
      const res = await api.post(`/od/volunteer/windows/${winId}/apply`, {});
      notify.success(res.data?.message || 'OD application submitted successfully.');
      await loadDashboard({ silent: true });
    } catch (err) {
      notify.error(err.response?.data?.error || 'Unable to submit OD application.');
    } finally {
      setApplyingWindowId(null);
    }
  };

  if (loading) {
    return <DashboardSkeleton variant="volunteer" />;
  }

  return (
    <div className="space-y-5">
      {/* V14 Greeting Header */}
      <BentoGreetingHeader
        name={vol.name || 'NSS Volunteer'}
        subtitle={
          vol.department
            ? `${vol.department}${vol.year_of_study ? ` (${vol.year_of_study})` : ''} · Track attendance %, live QR check-in, OD requests, and certificates.`
            : 'Track attendance %, live QR check-in, OD requests, and certificates.'
        }
        badges={[
          ...(vol.unit_number ? [{ label: vol.unit_number, tone: 'danger', dot: true }] : []),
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
        actions={
          <>
            <Link
              to="/volunteer/certificates"
              className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] text-xs font-semibold transition-colors tabular-nums"
            >
              <Award className="w-3.5 h-3.5 text-[#991B1B]" strokeWidth={1.75} /> Certificates (
              {data?.certificates?.length || 0})
            </Link>
            <Link
              to="/volunteer/checkin"
              className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" strokeWidth={1.75} /> QR Check-In
            </Link>
          </>
        }
      />

      {/* Top 12-Col Bento Mosaic */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Hero Attendance Card */}
        <div className="xl:col-span-4 flex">
          <div className="w-full flex [&>*]:w-full">
            <BentoHeroMetricCard
              eyebrow="Overall Attendance"
              value={attReport.hasAttendanceData ? `${attReport.attendancePercentage}%` : 'No data'}
              subtext={`${attReport.attendedEvents} / ${attReport.totalEvents} finalized events attended`}
              statusPill={
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${attTone.bg} ${attTone.text} ${attTone.border}`}
                >
                  {attTone.label}
                </span>
              }
              rightSlot={
                <CircularGauge
                  percentage={attReport.attendancePercentage}
                  hasData={attReport.hasAttendanceData}
                  size={68}
                />
              }
              primaryAction={{ to: '/volunteer/checkin', label: 'QR Check-In', icon: QrCode }}
              secondaryAction={{ to: '/volunteer/od', label: 'On-Duty (OD)', icon: FileCheck2 }}
              footer={
                <div className="w-full space-y-1.5">
                  <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${attTone.bar}`}
                      style={{
                        width: `${attReport.hasAttendanceData ? attReport.attendancePercentage : 0}%`
                      }}
                    />
                  </div>
                  {attReport.notMarkedEvents > 0 && (
                    <div className="text-[11px] text-[#D97706]">
                      {attReport.notMarkedEvents} open/unmarked event
                      {attReport.notMarkedEvents === 1 ? '' : 's'} pending finalization
                    </div>
                  )}
                </div>
              }
            />
          </div>
        </div>

        {/* Center 2x2 KPI Grid */}
        <div className="xl:col-span-4 grid grid-cols-2 gap-4">
          <BentoMiniStatCard
            accent="crimson"
            label="Events Attended"
            value={attReport.attendedEvents}
            badgeText="Marked PRESENT"
            icon={CheckCircle2}
          />
          <BentoMiniStatCard
            label="Events Conducted"
            value={attReport.totalEvents}
            badgeText="Finalized eligible"
            icon={CalendarDays}
          />
          <BentoMiniStatCard
            label="Events Missed"
            value={attReport.missedEvents}
            badgeText="Finalized ABSENT"
            icon={XCircle}
          />
          <BentoMiniStatCard
            label="Certificates"
            value={data?.certificates?.length || 0}
            badgeText={data?.certificates?.length ? 'Ready to download' : 'Attend events to earn'}
            icon={Award}
          />
        </div>

        {/* Right Tall Chart / Academic Breakdown Card */}
        <div className="xl:col-span-4 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.02em] text-[#172033]">
                {chartTab === 'trend' ? 'Attendance Trend' : 'By Academic Year'}
              </h2>
              <p className="text-[11px] text-[#646D67]">Chronological outcome</p>
            </div>
            <div className="inline-flex p-0.5 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
              {[
                { key: 'trend', label: 'Trend' },
                { key: 'yearly', label: 'Yearly' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setChartTab(t.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                    chartTab === t.key ? 'bg-[#172033] text-white' : 'text-[#646D67] hover:text-[#172033]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {chartTab === 'trend' ? (
            <div className="h-56 w-full">
              {(attReport.attendanceTrend || []).length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No Chart Data Yet"
                  description="Your trend plots once finalized events are recorded."
                  className="h-full py-4"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={attReport.attendanceTrend}>
                    <CartesianGrid vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={36} />
                    <Tooltip
                      formatter={(val, _name, item) => [
                        val === 100 ? 'Present (100%)' : 'Absent (0%)',
                        item.payload.title
                      ]}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.event_date || label}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px'
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="attendancePercentage"
                      name="Attendance %"
                      stroke="#991B1B"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#172033', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          ) : (attReport.academicYearBreakdown || []).length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No Academic Year Data"
              description="Yearly percentage breakdown appears once events are conducted."
              className="py-6"
            />
          ) : (
            <div className="overflow-x-auto max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-2 pr-2">Year</th>
                    <th className="py-2 px-2 text-center">Att</th>
                    <th className="py-2 px-2 text-center">Miss</th>
                    <th className="py-2 pl-2 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {attReport.academicYearBreakdown.map((row) => {
                    const rowTone = getAttendanceTone(row.attendancePercentage, row.hasAttendanceData);
                    return (
                      <tr key={row.academicYear}>
                        <td className="py-2.5 pr-2 font-mono font-semibold text-[#172033]">{row.academicYear}</td>
                        <td className="py-2.5 px-2 text-center font-mono text-[#15803D]">{row.attended}</td>
                        <td className="py-2.5 px-2 text-center font-mono text-[#DC2626]">{row.missed}</td>
                        <td className="py-2.5 pl-2 text-right">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono border ${rowTone.bg} ${rowTone.text} ${rowTone.border}`}>
                            {row.hasAttendanceData ? `${row.attendancePercentage}%` : '—'}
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

      {/* Quick Volunteer Actions */}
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
              className="flex items-center gap-2.5 p-3 rounded-[20px] border border-[#E3E7E4] bg-[#FDFDFC] shadow-[0_1px_2px_rgba(19,26,21,0.03),0_4px_12px_-6px_rgba(19,26,21,0.08)] hover:border-[#991B1B]/35 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-12px_rgba(19,26,21,0.16)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] min-h-[52px]"
            >
              <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${item.tone}`}>
                <Icon className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <span className="text-xs font-semibold tracking-[-0.01em] text-[#172033] leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Filter Attendance History Card */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
              <Percent className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-semibold tracking-[-0.02em] text-[#172033]">Filter Attendance by Academic Year &amp; Dates</h2>
          </div>
          {hasAttFilters && (
            <button
              type="button"
              onClick={() => setAttFilters({ academicYear: '', startDate: '', endDate: '' })}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#475569] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset Filters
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

      {/* Recommended Events */}
      {recommendations.length > 0 && (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-[-0.02em] text-[#172033] flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#991B1B]" strokeWidth={1.75} /> Recommended Events
            </h2>
            <Link
              to="/volunteer/events"
              className="inline-flex items-center min-h-[32px] px-3 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
            >
              Browse all events
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recommendations.slice(0, 3).map((ev) => (
              <div key={ev.id} className="bg-[#F5F6F5] rounded-2xl border border-[#E3E7E4]/80 p-4 transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white">
                <div className="font-semibold text-[#172033] text-sm">{ev.title}</div>
                <div className="text-xs text-[#646D67] tabular-nums mt-0.5">
                  {ev.event_date} &middot; {ev.venue}
                </div>
                <div className="text-xs text-[#475569] mt-2">{ev.reasons?.join(' · ')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Middle Bento Row: OD Applications + Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold tracking-[-0.02em] text-[#172033] text-sm flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#991B1B]" strokeWidth={1.75} /> On-Duty (OD) Applications
            </h2>
            <Link
              to="/volunteer/od"
              className="inline-flex items-center min-h-[32px] px-3 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
            >
              OD Portal ({submittedOdApps.length}) &rarr;
            </Link>
          </div>

          <div className="divide-y divide-[#ECEEEB]">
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
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F5F6F5]/75 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-sm text-[#172033]">{item.event_title}</div>
                    <div className="text-xs text-[#646D67] tabular-nums">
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
                      <CheckCircle2 className="w-3.5 h-3.5" /> {item.application.status}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={applyingWindowId === item.window_id}
                      onClick={() => handleQuickOdApply(item.window_id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors shrink-0"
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

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#172033] text-sm flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#991B1B]" strokeWidth={1.75} /> Announcements
          </div>
          <div className="divide-y divide-[#ECEEEB]">
            {(data?.announcements || []).length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title="No Announcements Yet"
                description="Updates from your Programme Officer will appear here."
              />
            ) : (
              data.announcements.map((a) => (
                <div key={a.id} className="px-5 py-3.5 space-y-1 hover:bg-[#F5F6F5]/60 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-[#172033] text-sm">{a.title}</div>
                    <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#0F1F5C] shrink-0">
                      {a.unit_number || 'All Units'}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] whitespace-pre-line">{a.body}</p>
                  <div className="text-[11px] text-[#646D67] tabular-nums">
                    {new Date(a.created_at).toLocaleString('en-IN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Bento Row: Upcoming Events + Searchable Attendance History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
            <h2 className="font-semibold tracking-[-0.02em] text-[#172033] text-sm flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#646D67]" strokeWidth={1.75} /> Upcoming Events
            </h2>
            <Link
              to="/volunteer/events"
              className="inline-flex items-center min-h-[32px] px-3 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
            >
              View All
            </Link>
          </div>
          <div className="divide-y divide-[#ECEEEB]">
            {(data?.upcomingEvents || []).length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No Upcoming Events"
                description="Check Events & Sign Up later for upcoming activities."
              />
            ) : (
              data.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-2 text-sm hover:bg-[#F5F6F5]/75 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#172033] truncate">{ev.title}</div>
                    <div className="text-xs text-[#646D67] tabular-nums">
                      {String(ev.event_date).slice(0, 10)} &middot; {ev.venue}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] text-[#0F1F5C] text-[11px] font-semibold capitalize shrink-0">
                    {ev.signup_status || ev.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold tracking-[-0.02em] text-[#172033] text-sm">
                Event-Wise Attendance History ({(attReport.eventHistory || []).length})
              </h2>
              <p className="text-[11px] text-[#646D67]">
                Present / Absent counts are based on finalized events
              </p>
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search event..."
                className="w-full h-9 pl-8 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#991B1B] text-xs text-[#172033]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#ECEEEB] text-sm max-h-96 overflow-y-auto">
            {filteredHistory.length === 0 ? (
              <EmptyState
                icon={QrCode}
                title="No Attendance History Found"
                description="Eligible unit events and your Present/Absent/Not Marked attendance records will appear here."
              />
            ) : (
              filteredHistory.map((ev) => {
                const badge =
                  ev.attendanceStatus === 'present'
                    ? { label: 'Present', cls: 'bg-emerald-50 border-emerald-200 text-[#15803D]' }
                    : ev.attendanceStatus === 'absent'
                    ? { label: 'Absent', cls: 'bg-red-50 border-red-200 text-[#DC2626]' }
                    : { label: 'Not Marked', cls: 'bg-amber-50 border-amber-200 text-[#D97706]' };
                return (
                  <div
                    key={ev.event_id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F5F6F5]/75 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#172033] text-xs sm:text-sm truncate">{ev.title}</div>
                      <div className="text-[11px] text-[#646D67] font-mono tabular-nums mt-0.5">
                        {ev.event_date} &middot; {ev.unit_number || 'ALL UNITS'} &middot; {ev.academicYear}
                        {ev.method ? ` · ${ev.method.toUpperCase()}` : ''}
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
