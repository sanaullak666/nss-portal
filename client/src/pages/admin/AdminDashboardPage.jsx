import { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">University Analytics</h1>
          <p className="text-sm text-[#475569] mt-1">
            All NSS Units &middot; Registration Portal{' '}
            <span className="font-semibold text-[#0F172A]">
              {data?.acceptingRegistrations ? 'Open' : 'Closed'}
            </span>{' '}
            &middot; Completion target{' '}
            <span className="font-mono tabular-nums font-semibold text-[#0F1F5C]">
              {data?.requiredHours} hrs
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#475569]" strokeWidth={1.5} /> Volunteer Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Report Excel
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Total Registrations</div>
            <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-[10px] font-medium">LIVE</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#64748B] tabular-nums mt-1">
            Today: {stats.todayRegistrations || 0}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Active Volunteers</div>
            <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-[10px] font-medium">LIVE</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Selected &amp; active</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Verified Hours</div>
            <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-[10px] font-medium">LIVE</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Across all units</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#64748B]">Events &amp; Certificates</div>
            <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-[10px] font-medium">LIVE</span>
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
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
