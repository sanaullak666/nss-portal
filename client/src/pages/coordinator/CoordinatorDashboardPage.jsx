import { useCallback, useEffect, useState } from 'react';
import { Award, ClipboardList, Clock, FileSpreadsheet, UserCheck } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';
import AttendanceReportSection from '../../components/AttendanceReportSection';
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

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#091442] text-white p-6 sm:p-7 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-mono text-slate-100">
              {user?.unit_number} &middot; COORDINATOR PORTAL
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {user?.unit_number} Overview
            </h1>
            <p className="text-sm text-slate-300">
              Unit Coordinator &middot; {user?.name}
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
            <div className="text-xs font-semibold text-[#64748B]">Unit Service Hours</div>
            <span className="w-8 h-8 rounded-lg bg-[#EEF2FF] text-[#0F1F5C] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" strokeWidth={1.5} />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0F172A] mt-2">
            {stats.totalHours || 0}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Verified hours</div>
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

      {/* Unit-Scoped Percentage-Based Attendance Analytics */}
      <AttendanceReportSection
        initialReport={data?.attendanceReport || null}
        isCoordinator
        scopedUnit={data?.unit || user?.unit_number}
      />

      <AnalyticsCharts data={data} />
    </div>
  );
}
