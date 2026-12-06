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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {user?.unit_number} Overview
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Unit Coordinator &middot; {user?.name}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold hover:bg-[#F8FAFC] transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#475569]" strokeWidth={1.5} /> Unit Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} /> Unit Report Excel
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-semibold text-[#64748B]">Unit Registrations</div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalRegistrations || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Total applications</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-semibold text-[#64748B]">Unit Volunteers</div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalVolunteers || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Active roster</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-semibold text-[#64748B]">Unit Service Hours</div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Verified hours</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="text-xs font-semibold text-[#64748B]">Events &amp; Certificates</div>
          <div className="text-2xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalEvents || 0}
          </div>
          <div className="text-xs text-[#64748B] tabular-nums mt-1">
            {stats.totalCertificates || 0} certificates issued
          </div>
        </div>
      </div>

      <AnalyticsCharts data={data} />
    </div>
  );
}
