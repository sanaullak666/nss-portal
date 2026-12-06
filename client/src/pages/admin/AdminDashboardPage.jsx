import { useCallback, useEffect, useState } from 'react';
import { Award, CalendarDays, Clock, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AnalyticsCharts from '../../components/AnalyticsCharts';

export default function AdminDashboardPage() {
  const { user } = useAuth();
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
      <div className="py-16 text-center text-slate-500">Loading university-wide analytics...</div>
    );
  }

  const stats = data?.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div>
          <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
            System Administrator &bull; All NSS Units
          </div>
          <h1 className="text-2xl font-extrabold mt-1">Welcome, {user?.name}</h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1">
            Portal: <strong>{data?.acceptingRegistrations ? 'OPEN' : 'CLOSED'}</strong> &bull;
            Completion Target: <strong>{data?.requiredHours} hrs</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/exports/volunteer-hours"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#0F1F5C] text-xs font-bold shadow hover:bg-slate-100"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Volunteer Hours Excel
          </a>
          <a
            href="/api/exports/unit-report"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-[#0F1F5C] text-xs font-bold shadow hover:bg-amber-300"
          >
            <FileSpreadsheet className="w-4 h-4" /> Unit Report Excel
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>TOTAL REGISTRATIONS</span>
            <Users className="w-4 h-4 text-[#0F1F5C]" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalRegistrations || 0}</div>
          <div className="text-xs text-slate-500 mt-0.5">Today: {stats.todayRegistrations || 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>ACTIVE VOLUNTEERS</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{stats.totalVolunteers || 0}</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>VERIFIED HOURS</span>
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
            {stats.totalEvents || 0}{' '}
            <span className="text-sm font-semibold text-slate-500">
              / {stats.totalCertificates || 0} certs
            </span>
          </div>
        </div>
      </div>

      <AnalyticsCharts data={data} />

      {/* Recent Audit Log */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C] text-sm flex items-center gap-2">
          <Award className="w-4 h-4" /> Recent Audit Logs
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {(data?.recentAuditLogs || []).length === 0 ? (
            <div className="p-6 text-center text-slate-500">No audit entries yet.</div>
          ) : (
            data.recentAuditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[#0F1F5C] mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-700">{log.details}</span>
                </div>
                <div className="text-slate-400">
                  {log.performed_by} &bull; {new Date(log.created_at).toLocaleString('en-IN')}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
