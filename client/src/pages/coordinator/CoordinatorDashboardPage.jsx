import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';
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
      <div className="py-16 text-center text-slate-500">
        Loading {user?.unit_number} analytics...
      </div>
    );
  }

  const stats = data?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div>
          <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
            Unit Coordinator &bull; {user?.unit_number}
          </div>
          <h1 className="text-2xl font-extrabold mt-1">Welcome, {user?.name}</h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1">
            Scoped analytics &amp; operations for <strong>{user?.unit_number}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0F1F5C] text-xs font-bold shadow hover:bg-slate-100"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Unit Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-[#0F1F5C] text-xs font-bold shadow hover:bg-amber-300"
          >
            <FileSpreadsheet className="w-4 h-4" /> Unit Report Excel
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>UNIT REGISTRATIONS</span>
            <Users className="w-4 h-4 text-[#0F1F5C]" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalRegistrations || 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>UNIT VOLUNTEERS</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalVolunteers || 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>UNIT SERVICE HOURS</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalHours || 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>EVENTS / CERTS</span>
            <CalendarDays className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            {stats.totalEvents || 0} / {stats.totalCertificates || 0}
          </div>
        </div>
      </div>

      <AnalyticsCharts data={data} />
    </div>
  );
}
