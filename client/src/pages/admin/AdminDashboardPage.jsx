import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CalendarDays, CheckSquare, ClipboardCheck, ClipboardList, FileCheck2, FileSpreadsheet, Megaphone, Percent, Plus, UserCheck, Users } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';

export default function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return <DashboardSkeleton variant="admin" />;
  }

  const stats = data?.stats || {};
  const attSummary = data?.attendanceReport?.summary || {};
  const overallAttLabel = attSummary.hasAttendanceData
    ? `${attSummary.overallAttendancePercentage}%`
    : 'No data';

  return (
    <div className="space-y-6">
      {/* Institutional Admin Hero Banner */}
      <div className="rounded-2xl bg-[#091442] text-white p-6 sm:p-7 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-medium border ${
                  data?.acceptingRegistrations
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                    : 'bg-red-500/15 text-red-200 border-red-400/30'
                }`}
              >
                PORTAL: {data?.acceptingRegistrations ? 'OPEN' : 'CLOSED'}
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-slate-100">
                ATTENDANCE: {attSummary.hasAttendanceData ? `${attSummary.overallAttendancePercentage}%` : 'NO DATA'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              University Analytics
            </h1>
            <p className="text-sm text-slate-300">
              All NSS Units &middot; Real-time registrations, event attendance percentages, and audit activity
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href="/api/exports/volunteer-hours"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors duration-150"
            >
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Volunteer Hours Excel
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

      {/* Bento KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Total Registrations</div>
            <span className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#0F1F5C] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#64748B] tabular-nums mt-1">
            Today: {stats.todayRegistrations || 0} applications
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Active Volunteers</div>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Selected &amp; active roster</div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Overall Attendance</div>
            <span className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" strokeWidth={1.6} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {overallAttLabel}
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

      {/* Quick Admin Tasks */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3">
          Quick Tasks
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { to: '/admin/applicants', label: 'Review Applicants', icon: CheckSquare, tone: 'bg-[#EEF2FF] text-[#0F1F5C]' },
            { to: '/admin/events', label: 'Manage Events', icon: CalendarDays, tone: 'bg-emerald-50 text-[#15803D]' },
            { to: '/admin/attendance-report', label: 'Attendance Report', icon: ClipboardCheck, tone: 'bg-[#FEF2F2] text-[#991B1B]' },
            { to: '/admin/coordinators', label: 'Unit Leaders', icon: Users, tone: 'bg-sky-50 text-sky-700' },
            { to: '/admin/certificates', label: 'Certificates', icon: Award, tone: 'bg-amber-50 text-amber-700' },
            { to: '/admin/announcements', label: 'Send Notice', icon: Megaphone, tone: 'bg-slate-100 text-[#172033]' }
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

      {/* On-Duty (OD) Management Section */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" strokeWidth={1.6} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[#172033]">On-Duty (OD) Management</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Configure OD application windows using existing NSS events and review PRESENT-verified volunteer requests.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              to="/admin/od?tab=applications"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#172033] transition-colors"
            >
              <ClipboardCheck className="w-4 h-4 text-[#0F1F5C]" /> Review Applications (
              {data?.odSummary?.pendingApplications || 0})
            </Link>
            <Link
              to="/admin/od?action=create"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} /> Create OD Application Window
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
            <div className="text-[11px] font-semibold text-[#64748B]">Open OD Windows</div>
            <div className="text-xl font-bold tabular-nums text-[#15803D] mt-0.5">
              {data?.odSummary?.openWindows || 0}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
            <div className="text-[11px] font-semibold text-[#64748B]">Scheduled Windows</div>
            <div className="text-xl font-bold tabular-nums text-[#2563EB] mt-0.5">
              {data?.odSummary?.scheduledWindows || 0}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
            <div className="text-[11px] font-semibold text-[#64748B]">Pending Review</div>
            <div className="text-xl font-bold tabular-nums text-[#D97706] mt-0.5">
              {data?.odSummary?.pendingApplications || 0}
            </div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
            <div className="text-[11px] font-semibold text-[#64748B]">Approved ODs</div>
            <div className="text-xl font-bold tabular-nums text-[#172033] mt-0.5">
              {data?.odSummary?.approvedApplications || 0}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Audit Log */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base">
          Recent Audit Logs
        </div>
        <div className="divide-y divide-[#E2E8F0] text-xs">
          {(data?.recentAuditLogs || []).length === 0 ? (
            <div className="p-6 text-center text-[#64748B]">No audit entries yet</div>
          ) : (
            data.recentAuditLogs.map((log) => (
              <div key={log.id} className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 hover:bg-[#F8FAFC] transition-colors">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] font-semibold text-[11px] text-[#0F1F5C] capitalize">
                    {String(log.action || 'activity').toLowerCase().replace(/_/g, ' ')}
                  </span>
                  <span className="text-[#475569]">{log.details}</span>
                </div>
                <div className="text-[#64748B] tabular-nums shrink-0">
                  {log.performed_by} &middot; {new Date(log.created_at).toLocaleString('en-IN')}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
