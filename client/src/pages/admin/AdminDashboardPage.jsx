import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  Megaphone,
  Plus,
  Search,
  UserCheck,
  Users
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import { getAttendanceTone } from '../../components/AttendanceReportSection';
import {
  BentoGreetingHeader,
  BentoHeroMetricCard,
  BentoMiniStatCard
} from '../../components/BentoDashboardBlocks';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import { Button } from '@/components/ui/button';

const SELECTION_TONES = {
  Selected: 'bg-[#15803D]',
  Active: 'bg-[#172033]',
  Rejected: 'bg-[#DC2626]'
};

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chartTab, setChartTab] = useState('units');
  const [activityTab, setActivityTab] = useState('volunteers');
  const [activitySearch, setActivitySearch] = useState('');

  const loadDashboard = useCallback(({ silent = false } = {}) => {
    return api
      .get('/dashboard/admin', { background: silent })
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useAutoRefresh(() => loadDashboard({ silent: true }));

  const stats = data?.stats || {};
  const attSummary = data?.attendanceReport?.summary || {};
  const overallAttLabel = attSummary.hasAttendanceData
    ? `${attSummary.overallAttendancePercentage}%`
    : 'No data';

  const unitMetrics = data?.attendanceReport?.unitComparisons || [];
  const registrationsPerUnit = data?.registrationsPerUnit || [];
  const eventsPerMonth = data?.eventsPerMonth || [];
  const selectedVsRejected = data?.selectedVsRejected || [];
  const totalSelection = selectedVsRejected.reduce((sum, item) => sum + Number(item.value || 0), 0);

  const filteredTopVolunteers = useMemo(() => {
    const list = (data?.attendanceReport?.volunteerReports || []).slice(0, 12);
    const q = activitySearch.trim().toLowerCase();
    if (!q) return list.slice(0, 8);
    return list
      .filter((v) =>
        [v.name, v.reg_code, v.unit_number, v.department]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 8);
  }, [data, activitySearch]);

  const filteredAuditLogs = useMemo(() => {
    const logs = data?.recentAuditLogs || [];
    const q = activitySearch.trim().toLowerCase();
    if (!q) return logs.slice(0, 8);
    return logs
      .filter((log) =>
        [log.action, log.performed_by, log.details]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 8);
  }, [data, activitySearch]);

  if (loading) {
    return <DashboardSkeleton variant="admin" />;
  }

  return (
    <div className="space-y-5">
      {/* V14 Editorial Greeting Header */}
      <BentoGreetingHeader
        name={user?.name || 'Administrator'}
        subtitle="Pondicherry University NSS · All Units analytics, attendance percentages, OD approvals, and audit feed."
        badges={[
          {
            label: `Portal: ${data?.acceptingRegistrations ? 'OPEN' : 'CLOSED'}`,
            tone: data?.acceptingRegistrations ? 'success' : 'danger',
            dot: true
          },
          {
            label: attSummary.hasAttendanceData
              ? `Overall Attendance: ${attSummary.overallAttendancePercentage}%`
              : 'Attendance: No Data'
          }
        ]}
        actions={
          <>
            <a
              href="/api/exports/volunteer-hours"
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] text-[14px] font-semibold transition-colors shadow-[0_1px_3px_rgba(15,23,42,0.04)] whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" strokeWidth={1.75} /> Volunteer Hours Excel
            </a>
            <a
              href="/api/exports/unit-report"
              className="inline-flex items-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-[14px] font-semibold transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.75} /> Unit Report Excel
            </a>
          </>
        }
      />

      {/* V14 Top 12-Col Bento Mosaic */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Zone A: Left Hero Attendance Metric Card */}
        <div className="xl:col-span-4 flex">
          <div className="w-full flex [&>*]:w-full">
            <BentoHeroMetricCard
              eyebrow="Overall Attendance Rate"
              value={overallAttLabel}
              subtext={`${attSummary.totalAttendedInstances || 0} / ${attSummary.totalAttendanceRecords || 0} finalized eligible instances`}
              statusPill={
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium border ${
                    attSummary.hasAttendanceData && attSummary.overallAttendancePercentage >= 75
                      ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                      : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                  }`}
                >
                  {attSummary.hasAttendanceData ? `${attSummary.totalEvents || 0} events` : 'Awaiting events'}
                </span>
              }
              primaryAction={{ to: '/admin/attendance-report', label: 'Attendance Report', icon: ClipboardCheck }}
              secondaryAction={{ to: '/admin/events', label: 'Manage Events', icon: CalendarDays }}
              footer={
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#F8FAFC] px-2 py-2">
                    <div className="text-[13px] font-medium uppercase text-[#64748B]">Present</div>
                    <div className="text-[15px] font-semibold tabular-nums text-[#15803D]">
                      {attSummary.totalAttendedInstances || 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] px-2 py-2">
                    <div className="text-[13px] font-medium uppercase text-[#64748B]">Missed</div>
                    <div className="text-[15px] font-semibold tabular-nums text-[#DC2626]">
                      {attSummary.totalMissedInstances || 0}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] px-2 py-2">
                    <div className="text-[13px] font-medium uppercase text-[#64748B]">Units</div>
                    <div className="text-[15px] font-semibold tabular-nums text-[#172033]">
                      {unitMetrics.length || 4}
                    </div>
                  </div>
                </div>
              }
            />
          </div>
        </div>

        {/* Zone B: Center 2x2 KPI Grid (with Signature NSS Crimson Gradient Card) */}
        <div className="xl:col-span-4 grid grid-cols-2 gap-4">
          <BentoMiniStatCard
            accent="crimson"
            label="Active Volunteers"
            value={stats.totalVolunteers || 0}
            badgeText="Selected & active"
            icon={UserCheck}
          />
          <BentoMiniStatCard
            label="Registrations"
            value={stats.totalRegistrations || 0}
            badgeText={`Today +${stats.todayRegistrations || 0}`}
            icon={ClipboardList}
          />
          <BentoMiniStatCard
            label="Events & Certs"
            value={stats.totalEvents || 0}
            badgeText={`${stats.totalCertificates || 0} certificates`}
            icon={Award}
          />
          <BentoMiniStatCard
            label="Pending OD"
            value={data?.odSummary?.pendingApplications || 0}
            badgeText={`${data?.odSummary?.openWindows || 0} open windows`}
            icon={FileCheck2}
          />
        </div>

        {/* Zone C: Right Tall Chart Card */}
        <div className="xl:col-span-4 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">
                {chartTab === 'units'
                  ? 'Unit Participation'
                  : chartTab === 'registrations'
                  ? 'Registrations by Unit'
                  : 'Events by Month'}
              </h2>
              <p className="text-[13px] font-medium text-[#646D67]">Live portal metrics</p>
            </div>
            <div className="inline-flex p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
              {[
                { key: 'units', label: 'Units' },
                { key: 'registrations', label: 'Regs' },
                { key: 'monthly', label: 'Monthly' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setChartTab(t.key)}
                  className={`px-3 min-h-[36px] rounded-full text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    chartTab === t.key ? 'bg-[#172033] text-white font-semibold' : 'text-[#646D67] hover:text-[#172033]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-56 w-full">
            {chartTab === 'units' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unitMetrics}>
                  <CartesianGrid vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="volunteers" name="Volunteers" fill="#172033" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="conductedEvents" name="Events" fill="#991B1B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'registrations' && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={registrationsPerUnit}>
                  <CartesianGrid vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="count" name="Registrations" fill="#991B1B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartTab === 'monthly' &&
              (eventsPerMonth.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No Monthly Events Yet"
                  description="Events will plot here once scheduled."
                  className="h-full py-4"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={eventsPerMonth}>
                    <CartesianGrid vertical={false} stroke="#F1F5F9" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={28} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                        fontSize: '12px'
                      }}
                    />
                    <Bar dataKey="count" name="Events" fill="#172033" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ))}
          </div>
        </div>
      </div>

      {/* Quick Admin Tasks Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { to: '/admin/applicants', label: 'Review Applicants', icon: CheckSquare, tone: 'bg-[#EEF2FF] text-[#0F1F5C]' },
          { to: '/admin/coordinators', label: 'Leaders Panel', icon: Users, tone: 'bg-sky-50 text-sky-700' },
          { to: '/admin/certificates', label: 'Certificates', icon: Award, tone: 'bg-amber-50 text-amber-700' },
          { to: '/admin/announcements', label: 'Send Notice', icon: Megaphone, tone: 'bg-slate-100 text-[#172033]' }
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
              <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#172033] leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Bottom 12-Col Bento Row: Left Progress & OD Controls + Right Searchable Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Column: Selection Breakdown + OD Management */}
        <div className="xl:col-span-5 space-y-5">
          {/* Selection & Unit Attendance Progress */}
          <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">Selection &amp; Unit Standing</h2>
                <p className="text-[13px] font-medium text-[#646D67]">
                  {totalSelection.toLocaleString('en-IN')} applications processed
                </p>
              </div>
              <Link
                to="/admin/applicants"
                className="inline-flex items-center min-h-[36px] px-3.5 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-[14px] font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors whitespace-nowrap"
              >
                View All
              </Link>
            </div>

            <div className="space-y-3">
              {selectedVsRejected.map((entry) => {
                const count = Number(entry.value || 0);
                const pct = totalSelection > 0 ? Math.round((count / totalSelection) * 100) : 0;
                const barClass = SELECTION_TONES[entry.name] || 'bg-[#64748B]';
                return (
                  <div key={entry.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[15px]">
                      <span className="font-normal text-[#172033]">{entry.name}</span>
                      <span className="text-[13px] font-medium tabular-nums text-[#475569]">
                        {count.toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F5F6F5] overflow-hidden">
                      <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {unitMetrics.length > 0 && (
              <div className="pt-4 border-t border-[#ECEEEB] space-y-2.5">
                <div className="text-[13px] font-medium uppercase tracking-wider text-[#646D67]">
                  Unit Attendance %
                </div>
                {unitMetrics.map((u) => {
                  const tone = getAttendanceTone(u.attendancePercentage, u.hasAttendanceData);
                  return (
                    <div key={u.unit_number} className="flex items-center gap-3 text-[15px]">
                      <span className="w-16 text-[13px] font-medium text-[#172033] shrink-0">
                        {u.unit_number}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[#F5F6F5] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${tone.bar}`}
                          style={{ width: `${u.hasAttendanceData ? u.attendancePercentage : 0}%` }}
                        />
                      </div>
                      <span className={`w-14 text-right text-[13px] font-medium tabular-nums ${tone.text}`}>
                        {u.hasAttendanceData ? `${u.attendancePercentage}%` : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* On-Duty (OD) Management */}
          <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">On-Duty (OD) Management</h2>
                  <p className="text-[13px] font-medium text-[#646D67] mt-0.5">
                    Configure windows from existing events &amp; review PRESENT requests.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-2xl bg-[#F5F6F5] border border-[#E3E7E4]/80 px-3 py-2.5">
                <div className="text-[13px] font-medium text-[#646D67]">Open</div>
                <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[#15803D]">
                  {data?.odSummary?.openWindows || 0}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F5F6F5] border border-[#E3E7E4]/80 px-3 py-2.5">
                <div className="text-[13px] font-medium text-[#646D67]">Scheduled</div>
                <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[#2563EB]">
                  {data?.odSummary?.scheduledWindows || 0}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F5F6F5] border border-[#E3E7E4]/80 px-3 py-2.5">
                <div className="text-[13px] font-medium text-[#646D67]">Pending</div>
                <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[#D97706]">
                  {data?.odSummary?.pendingApplications || 0}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F5F6F5] border border-[#E3E7E4]/80 px-3 py-2.5">
                <div className="text-[13px] font-medium text-[#646D67]">Approved</div>
                <div className="text-[18px] font-semibold tracking-[-0.02em] tabular-nums text-[#172033]">
                  {data?.odSummary?.approvedApplications || 0}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="secondary" size="sm" className="flex-1 min-w-[140px] gap-1.5">
                <Link to="/admin/od?tab=applications">
                  <ClipboardCheck className="w-3.5 h-3.5 text-[#0F1F5C]" /> Review Requests ({data?.odSummary?.pendingApplications || 0})
                </Link>
              </Button>
              <Button asChild variant="primary" size="sm" className="flex-1 min-w-[150px] gap-1.5">
                <Link to="/admin/od?action=create">
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} /> Create OD Application Window
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: Searchable Recent Activities / Top Volunteers */}
        <div className="xl:col-span-7 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">Recent Activities &amp; Rankings</h2>
              <div className="inline-flex p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
                <button
                  type="button"
                  onClick={() => setActivityTab('volunteers')}
                  className={`px-3 min-h-[36px] rounded-full text-[13px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    activityTab === 'volunteers' ? 'bg-[#172033] text-white font-semibold' : 'text-[#646D67]'
                  }`}
                >
                  Top Volunteers
                </button>
                <button
                  type="button"
                  onClick={() => setActivityTab('audit')}
                  className={`px-3 min-h-[36px] rounded-full text-[13px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    activityTab === 'audit' ? 'bg-[#172033] text-white font-semibold' : 'text-[#646D67]'
                  }`}
                >
                  Audit Logs
                </button>
              </div>
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Search..."
                className="w-full h-10 sm:h-9 pl-8 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#991B1B] text-[16px] sm:text-[15px] font-normal text-[#172033]"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-[#ECEEEB]">
            {activityTab === 'volunteers' ? (
              filteredTopVolunteers.length === 0 ? (
                <EmptyState
                  icon={Award}
                  title="No Matching Volunteers"
                  description="Volunteer rankings appear once finalized event attendance records exist."
                  className="py-12"
                />
              ) : (
                filteredTopVolunteers.map((v, idx) => {
                  const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                  return (
                    <div
                      key={v.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F5F6F5]/75 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-[#172033] text-[13px] font-medium flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[15px] font-normal text-[#172033] truncate">{v.name}</div>
                          <div className="text-[13px] font-medium text-[#646D67] truncate">
                            <span className="text-[#0F1F5C]">{v.unit_number}</span>
                            {v.reg_code ? (
                              <>
                                {' · '}
                                <span className="font-mono">{v.reg_code}</span>
                              </>
                            ) : null}
                            {v.department ? ` · ${v.department}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline text-[13px] font-medium tabular-nums text-[#64748B]">
                          {v.attendedEvents} / {v.totalEvents}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                        >
                          {v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No data'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )
            ) : filteredAuditLogs.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No Audit Logs Found"
                description="Administrative actions will be recorded here automatically."
                className="py-12"
              />
            ) : (
              filteredAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 hover:bg-[#F5F6F5]/75 transition-colors text-[15px] font-normal"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EEF2FF] font-medium text-[13px] text-[#0F1F5C] shrink-0">
                      {log.action.replaceAll('_', ' ')}
                    </span>
                    <span className="font-normal text-[#172033] truncate">{log.performed_by}</span>
                    <span className="text-[13px] font-medium text-[#475569] truncate">{log.details}</span>
                  </div>
                  <span className="text-[13px] font-medium text-[#64748B] tabular-nums shrink-0">
                    {new Date(log.created_at).toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
