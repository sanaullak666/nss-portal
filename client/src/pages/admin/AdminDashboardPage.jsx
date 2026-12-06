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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#111827]/10 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#111827]">University Analytics</h1>
          <p className="text-sm text-[#4B5565] mt-1">
            All NSS Units &middot; Registration Portal{' '}
            <span className="font-medium text-[#111827]">
              {data?.acceptingRegistrations ? 'Open' : 'Closed'}
            </span>{' '}
            &middot; Completion target{' '}
            <span className="font-mono tabular-nums font-medium text-[#111827]">
              {data?.requiredHours} hrs
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#111827]/15 text-[#111827] text-xs font-medium hover:bg-[#ECEFF4] transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} /> Volunteer Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Report Excel
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Total registrations</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#6B7487] tabular-nums mt-1">
            Today: {stats.todayRegistrations || 0}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Active volunteers</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#6B7487] mt-1">Selected &amp; active</div>
        </div>
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Verified hours</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#6B7487] mt-1">Across all units</div>
        </div>
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Events &amp; certificates</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalEvents || 0}
          </div>
          <div className="text-xs text-[#6B7487] tabular-nums mt-1">
            {stats.totalCertificates || 0} certificates issued
          </div>
        </div>
      </div>

      <AnalyticsCharts data={data} />

      {/* Recent Audit Log */}
      <div className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 font-semibold text-[#111827] text-sm">
          Recent Audit Logs
        </div>
        <div className="divide-y divide-[#111827]/8 text-xs">
          {(data?.recentAuditLogs || []).length === 0 ? (
            <div className="p-6 text-center text-[#6B7487]">No audit entries yet</div>
          ) : (
            data.recentAuditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded-md bg-[#ECEFF4] font-mono text-xs font-medium text-[#0F1F5C] mr-2">
                    {log.action}
                  </span>
                  <span className="text-[#4B5565]">{log.details}</span>
                </div>
                <div className="text-[#6B7487] tabular-nums">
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
