import { useCallback, useEffect, useState } from 'react';
import { Award, ClipboardList, Clock, FileSpreadsheet, UserCheck } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';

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
    return (
      <div className="py-16 text-center text-sm text-[#6B7487]">
        Loading university-wide analytics
      </div>
    );
  }

  const stats = data?.stats || {};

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
                TARGET: {data?.requiredHours} HRS
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              University Analytics
            </h1>
            <p className="text-sm text-slate-300">
              All NSS Units &middot; Real-time registrations, verified service hours, and audit activity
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
            <div className="text-xs font-semibold text-[#64748B]">Verified Hours</div>
            <span className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#0F1F5C] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Across all NSS units</div>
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

      <AnalyticsCharts data={data} />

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
              <div key={log.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F8FAFC] transition-colors">
                <div>
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] font-mono text-xs font-medium text-[#0F1F5C] mr-2">
                    {log.action}
                  </span>
                  <span className="text-[#475569]">{log.details}</span>
                </div>
                <div className="text-[#64748B] tabular-nums">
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
