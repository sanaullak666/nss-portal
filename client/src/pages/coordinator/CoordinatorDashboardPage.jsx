import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarDays, CheckSquare, ClipboardCheck, ClipboardList, FileSpreadsheet, Megaphone, Percent, UserCheck } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';

export default function CoordinatorDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return <DashboardSkeleton variant="admin" />;
  }

  const stats = data?.stats || {};
  const attSummary = data?.attendanceReport?.summary || {};
  const unitAttLabel = attSummary.hasAttendanceData
    ? `${attSummary.overallAttendancePercentage}%`
    : 'No data';

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#091442] text-white p-6 sm:p-7 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-slate-100">
                {user?.unit_number} &middot; UNIT LEADER PORTAL
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-slate-100">
                ATTENDANCE: {attSummary.hasAttendanceData ? `${attSummary.overallAttendancePercentage}%` : 'NO DATA'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {user?.unit_number} Overview
            </h1>
            <p className="text-sm text-slate-300">
              Unit Leader &middot; {user?.name}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href="/api/exports/volunteer-hours"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors duration-150"
            >
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Hours Excel
            </a>
            <a
              href="/api/exports/unit-report"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0F1F5C] text-xs font-semibold transition-colors duration-150"
            >
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Report Excel
            </a>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Unit Registrations</div>
            <span className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#0F1F5C] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Total applications</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Unit Volunteers</div>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Active roster</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Unit Attendance %</div>
            <span className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" strokeWidth={1.6} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {unitAttLabel}
          </div>
          <div className="text-xs text-[#64748B] tabular-nums mt-1">
            {attSummary.totalAttendedInstances || 0} / {attSummary.totalAttendanceRecords || 0} finalized events
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Events &amp; Certificates</div>
            <span className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#C81E2B] flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalEvents || 0}
          </div>
          <div className="text-xs text-[#64748B] tabular-nums mt-1">
            {stats.totalCertificates || 0} certificates issued
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
          Quick Unit Actions
        </div>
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

      <AnalyticsCharts data={data} />
    </div>
  );
}
