import { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';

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
    return (
      <div className="py-16 text-center text-sm text-[#6B7487]">
        Loading {user?.unit_number} analytics
      </div>
    );
  }

  const stats = data?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#111827]/10 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#111827]">
            {user?.unit_number} Overview
          </h1>
          <p className="text-sm text-[#4B5565] mt-1">
            Unit Coordinator &middot; {user?.name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#111827]/15 text-[#111827] text-xs font-medium hover:bg-[#ECEFF4] transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} /> Unit Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Report Excel
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Unit registrations</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#6B7487] mt-1">Total applications</div>
        </div>
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Unit volunteers</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#6B7487] mt-1">Active roster</div>
        </div>
        <div className="bg-white rounded-xl border border-[#111827]/10 p-5 shadow-[0_1px_2px_rgba(17,24,39,0.05)]">
          <div className="text-xs font-medium text-[#6B7487]">Unit service hours</div>
          <div className="text-2xl font-semibold tabular-nums text-[#111827] mt-1.5">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#6B7487] mt-1">Verified hours</div>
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
    </div>
  );
}
