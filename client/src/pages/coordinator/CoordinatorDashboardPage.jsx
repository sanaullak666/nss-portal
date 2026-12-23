import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  Megaphone,
  Percent,
  Search,
  UserCheck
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

const SELECTION_TONES = {
  Selected: 'bg-[#15803D]',
  Active: 'bg-[#172033]',
  Rejected: 'bg-[#DC2626]'
};

export default function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chartTab, setChartTab] = useState('overview');
  const [searchTerm, setSearchTerm] = useState('');

  const loadDashboard = useCallback(({ silent = false } = {}) => {
    return api
      .get('/dashboard/coordinator', { background: silent })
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
  const unitAttLabel = attSummary.hasAttendanceData
    ? `${attSummary.overallAttendancePercentage}%`
    : 'No data';

  const unitMetrics = data?.attendanceReport?.unitComparisons || [];
  const eventsPerMonth = data?.eventsPerMonth || [];
  const selectedVsRejected = data?.selectedVsRejected || [];
  const totalSelection = selectedVsRejected.reduce((sum, item) => sum + Number(item.value || 0), 0);

  const filteredTopVolunteers = useMemo(() => {
    const list = (data?.attendanceReport?.volunteerReports || []).slice(0, 15);
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list.slice(0, 8);
    return list
      .filter((v) =>
        [v.name, v.reg_code, v.department]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 8);
  }, [data, searchTerm]);

  if (loading) {
    return <DashboardSkeleton variant="admin" />;
  }

  return (
    <div className="space-y-5">
      <BentoGreetingHeader
        name={user?.name || 'Unit Leader'}
        subtitle={`${user?.unit_number || 'Unit'} Overview · Unit applications, live QR attendance, and volunteer rankings.`}
        badges={[
          { label: `${user?.unit_number || 'UNIT'} · Unit Leader`, tone: 'danger', dot: true },
          {
            label: attSummary.hasAttendanceData
              ? `Unit Attendance: ${attSummary.overallAttendancePercentage}%`
              : 'Attendance: No Data'
          }
        ]}
        actions={
          <>
            <a
              href="/api/exports/volunteer-hours"
              className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] text-xs font-semibold transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" strokeWidth={1.75} /> Unit Hours Excel
            </a>
            <a
              href="/api/exports/unit-report"
              className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.75} /> Unit Report Excel
            </a>
          </>
        }
      />

      {/* Top 12-Col Bento Mosaic */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 flex">
          <div className="w-full flex [&>*]:w-full">
            <BentoHeroMetricCard
              eyebrow={`${user?.unit_number || 'Unit'} Attendance %`}
              value={unitAttLabel}
              subtext={`${attSummary.totalAttendedInstances || 0} / ${attSummary.totalAttendanceRecords || 0} finalized events`}
              statusPill={
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium border ${
                    attSummary.hasAttendanceData && attSummary.overallAttendancePercentage >= 75
                      ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                      : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                  }`}
                >
                  {user?.unit_number}
                </span>
              }
              primaryAction={{ to: '/coordinator/events', label: 'Unit Events & QR', icon: CalendarDays }}
              secondaryAction={{ to: '/coordinator/attendance-report', label: 'Report', icon: ClipboardCheck }}
              footer={
                <div className="grid grid-cols-2 gap-2 text-center">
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
                </div>
              }
            />
          </div>
        </div>

        <div className="xl:col-span-4 grid grid-cols-2 gap-4">
          <BentoMiniStatCard
            accent="crimson"
            label="Unit Volunteers"
            value={stats.totalVolunteers || 0}
            badgeText="Active roster"
            icon={UserCheck}
          />
          <BentoMiniStatCard
            label="Registrations"
            value={stats.totalRegistrations || 0}
            badgeText={`Today +${stats.todayRegistrations || 0}`}
            icon={ClipboardList}
          />
          <BentoMiniStatCard
            label="Unit Events"
            value={stats.totalEvents || 0}
            badgeText="Conducted & open"
            icon={Percent}
          />
          <BentoMiniStatCard
            label="Certificates"
            value={stats.totalCertificates || 0}
            badgeText="Issued in unit"
            icon={Award}
          />
        </div>

        <div className="xl:col-span-4 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">
                {chartTab === 'overview' ? 'Unit Activity' : 'Events by Month'}
              </h2>
              <p className="text-[13px] font-medium text-[#646D67]">Scoped to {user?.unit_number}</p>
            </div>
            <div className="inline-flex p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
              {[
                { key: 'overview', label: 'Overview' },
                { key: 'monthly', label: 'Monthly' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setChartTab(t.key)}
                  className={`px-3 min-h-[36px] rounded-full text-[13px] font-medium cursor-pointer transition-colors ${
                    chartTab === t.key ? 'bg-[#172033] text-white font-semibold' : 'text-[#646D67] hover:text-[#172033]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-56 w-full">
            {chartTab === 'overview' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unitMetrics}>
                  <CartesianGrid vertical={false} stroke="#F1F5F9" />
                  <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={28} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="volunteers" name="Volunteers" fill="#172033" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="conductedEvents" name="Events" fill="#991B1B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : eventsPerMonth.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No Monthly Events Yet"
                description="Monthly unit trends appear once events are scheduled."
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
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="count" name="Events" fill="#991B1B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Quick Unit Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {[
          { to: '/coordinator/applicants', label: 'Unit Applicants', icon: CheckSquare, tone: 'bg-[#EEF2FF] text-[#0F1F5C]' },
          { to: '/coordinator/events', label: 'Unit Events & QR', icon: CalendarDays, tone: 'bg-emerald-50 text-[#15803D]' },
          { to: '/coordinator/attendance-report', label: 'Attendance Report', icon: ClipboardCheck, tone: 'bg-[#FEF2F2] text-[#991B1B]' },
          { to: '/coordinator/certificates', label: 'Certificates', icon: Award, tone: 'bg-amber-50 text-amber-700' },
          { to: '/coordinator/announcements', label: 'Unit Notices', icon: Megaphone, tone: 'bg-slate-100 text-[#172033]' }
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

      {/* Bottom 12-Col Bento Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">Selection Status Breakdown</h2>
              <p className="text-[13px] font-medium text-[#646D67]">
                {totalSelection.toLocaleString('en-IN')} applications in {user?.unit_number}
              </p>
            </div>
            <Link
              to="/coordinator/applicants"
              className="inline-flex items-center min-h-[36px] px-3.5 rounded-full bg-[#F5F6F5] border border-[#E3E7E4] text-[14px] font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors"
            >
              Review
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
        </div>

        <div className="xl:col-span-7 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#172033]">Top Volunteers by Attendance %</h2>
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search volunteer..."
                className="w-full h-10 sm:h-9 pl-8 pr-3 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#991B1B] text-[16px] sm:text-[15px] font-normal text-[#172033]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#ECEEEB]">
            {filteredTopVolunteers.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No Unit Volunteer Data Yet"
                description="Rankings appear once finalized event attendance records exist."
                className="py-10"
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
                          <span className="font-mono">{v.reg_code}</span>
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
