import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  RotateCcw,
  Search,
  TrendingUp,
  XCircle
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AttendanceReportSection, {
  CircularGauge,
  getAttendanceTone
} from '../../components/AttendanceReportSection';
import DashboardSkeleton from '../../components/ui/DashboardSkeleton';
import EmptyState from '../../components/ui/EmptyState';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';

const STATUS_ORDER = { present: 3, not_marked: 2, absent: 1 };

function VolunteerAttendanceReportView() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: '',
    academicYear: '',
    attendanceStatus: '',
    unitScope: '',
    startDate: '',
    endDate: ''
  });
  const [sort, setSort] = useState({ key: 'event_date', dir: 'desc' });

  const loadVolunteerReport = useCallback(
    ({ silent = false, activeFilters = filters } = {}) => {
      return api
        .get('/dashboard/volunteer', {
          params: {
            academicYear: activeFilters.academicYear || undefined,
            startDate: activeFilters.startDate || undefined,
            endDate: activeFilters.endDate || undefined
          },
          background: silent
        })
        .then((res) => setData(res.data))
        .catch(() => {})
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [filters]
  );

  useEffect(() => {
    loadVolunteerReport({ activeFilters: filters });
  }, [loadVolunteerReport, filters]);

  useAutoRefresh(() => loadVolunteerReport({ silent: true, activeFilters: filters }));

  const attReport = data?.attendanceReport || {
    totalEvents: 0,
    attendedEvents: 0,
    missedEvents: 0,
    notMarkedEvents: 0,
    attendancePercentage: 0,
    hasAttendanceData: false,
    eventHistory: [],
    attendanceTrend: [],
    academicYearBreakdown: [],
    availableAcademicYears: []
  };

  const filteredAndSortedHistory = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = (attReport.eventHistory || []).filter((ev) => {
      if (q) {
        const hay = [ev.title, ev.venue, ev.academicYear, ev.method]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.attendanceStatus && ev.attendanceStatus !== filters.attendanceStatus) {
        return false;
      }
      if (filters.unitScope === 'unit' && !ev.unit_number) return false;
      if (filters.unitScope === 'campus' && ev.unit_number) return false;
      return true;
    });

    list.sort((a, b) => {
      const mult = sort.dir === 'asc' ? 1 : -1;
      if (sort.key === 'attendanceStatus') {
        const cmp = ((STATUS_ORDER[a.attendanceStatus] || 0) - (STATUS_ORDER[b.attendanceStatus] || 0)) * mult;
        if (cmp !== 0) return cmp;
      } else {
        const cmp =
          String(a[sort.key] || '').localeCompare(String(b[sort.key] || ''), undefined, {
            numeric: true
          }) * mult;
        if (cmp !== 0) return cmp;
      }
      return b.event_id - a.event_id;
    });

    return list;
  }, [attReport.eventHistory, filters, sort]);

  const toggleSort = (key) => {
    setSort((prev) => ({
      key,
      dir:
        prev.key === key
          ? prev.dir === 'desc'
            ? 'asc'
            : 'desc'
          : key === 'title'
          ? 'asc'
          : 'desc'
    }));
  };

  const hasFilters = Boolean(
    filters.search ||
      filters.academicYear ||
      filters.attendanceStatus ||
      filters.unitScope ||
      filters.startDate ||
      filters.endDate
  );

  const downloadCsv = () => {
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Event Title', 'Event Date', 'NSS Unit', 'Academic Year', 'Status', 'Method'];
    const rows = filteredAndSortedHistory.map((ev) => [
      ev.title,
      ev.event_date,
      ev.unit_number || 'ALL UNITS',
      ev.academicYear,
      ev.attendanceStatus === 'present'
        ? 'Present'
        : ev.attendanceStatus === 'absent'
        ? 'Absent'
        : 'Not Marked',
      ev.method ? ev.method.toUpperCase() : '-'
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `My_Attendance_Report_${filters.academicYear || 'All'}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <DashboardSkeleton variant="volunteer" />;
  }

  const attTone = getAttendanceTone(attReport.attendancePercentage, attReport.hasAttendanceData);

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          ...(user?.unit_number ? [{ label: user.unit_number }] : []),
          {
            label: attReport.hasAttendanceData
              ? `${attReport.attendancePercentage}% Attendance`
              : 'No Data',
            tone: attReport.hasAttendanceData && attReport.attendancePercentage >= 75 ? 'success' : 'neutral'
          }
        ]}
        title="Attendance Report"
        subtitle="Filter, sort, and review your percentage-based event attendance across academic years."
      />

      {/* 4 Summary Cards (Displayed First) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Events Conducted"
          value={attReport.totalEvents}
          subtext="Finalized eligible events"
          icon={CalendarDays}
          accent="crimson"
        />
        <StatCard
          label="Events Attended"
          value={attReport.attendedEvents}
          subtext="Marked PRESENT"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Events Missed"
          value={attReport.missedEvents}
          subtext="Finalized ABSENT"
          icon={XCircle}
          tone="crimson"
        />
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#646D67]">Overall Attendance</div>
            <div className={`text-2xl sm:text-3xl font-semibold tracking-[-0.03em] tabular-nums mt-1.5 ${attTone.text}`}>
              {attReport.hasAttendanceData ? `${attReport.attendancePercentage}%` : 'No data'}
            </div>
            <div className="text-xs text-[#646D67] mt-1 tabular-nums">
              {attReport.attendedEvents} / {attReport.totalEvents} events
            </div>
          </div>
          <CircularGauge
            percentage={attReport.attendancePercentage}
            hasData={attReport.hasAttendanceData}
            size={64}
          />
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold tracking-[-0.02em] text-[#172033]">Filter &amp; Sort Attendance</div>
          <div className="flex flex-wrap items-center gap-2">
            {hasFilters && (
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    search: '',
                    academicYear: '',
                    attendanceStatus: '',
                    unitScope: '',
                    startDate: '',
                    endDate: ''
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#475569] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={downloadCsv}
              disabled={filteredAndSortedHistory.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search event title or venue..."
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              className="w-full h-[46px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-sm text-[#172033] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={filters.academicYear}
            onChange={(e) => setFilters((prev) => ({ ...prev, academicYear: e.target.value }))}
            options={[
              { value: '', label: 'All Academic Years' },
              ...(attReport.availableAcademicYears || []).map((ay) => ({
                value: ay,
                label: `Academic Year ${ay}`
              }))
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.attendanceStatus}
            onChange={(e) => setFilters((prev) => ({ ...prev, attendanceStatus: e.target.value }))}
            options={[
              { value: '', label: 'All Attendance Statuses' },
              { value: 'present', label: 'Present Only' },
              { value: 'absent', label: 'Absent Only' },
              { value: 'not_marked', label: 'Not Marked Only' }
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.unitScope}
            onChange={(e) => setFilters((prev) => ({ ...prev, unitScope: e.target.value }))}
            options={[
              { value: '', label: 'All Event Scopes' },
              { value: 'unit', label: `${user?.unit_number || 'Unit'} Specific Events` },
              { value: 'campus', label: 'Campus-Wide Events (All Units)' }
            ]}
          />

          <ModernDatePicker
            id="vr_start_date"
            name="startDate"
            label="From Date (Optional)"
            minDate="2020-01-01"
            value={filters.startDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
          />

          <ModernDatePicker
            id="vr_end_date"
            name="endDate"
            label="To Date (Optional)"
            minDate="2020-01-01"
            value={filters.endDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
          />
        </div>
      </div>

      {/* Trend & Academic Year */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6">
          <h3 className="text-base font-semibold tracking-[-0.02em] text-[#172033] flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-[#991B1B]" /> Attendance Trend Chart
          </h3>
          <div className="h-56">
            {(attReport.attendanceTrend || []).length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="No Chart Data Yet"
                description="Your chronological attendance trend appears after finalized events."
                className="h-full py-4"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attReport.attendanceTrend}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="attendancePercentage"
                    name="Attendance Status %"
                    stroke="#0F1F5C"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#991B1B', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#172033] text-base">
            Academic-Year-Wise Summary
          </div>
          {(attReport.academicYearBreakdown || []).length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No Academic Year Data"
              description="Yearly summary appears once events are conducted."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F5F6F5] border-b border-[#ECEEEB] text-xs font-semibold text-[#646D67]">
                    <th className="py-3 px-4">Academic Year</th>
                    <th className="py-3 px-4 text-center">Events</th>
                    <th className="py-3 px-4 text-center">Attended</th>
                    <th className="py-3 px-4 text-center">Missed</th>
                    <th className="py-3 px-4 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {attReport.academicYearBreakdown.map((row) => {
                    const tone = getAttendanceTone(row.attendancePercentage, row.hasAttendanceData);
                    return (
                      <tr key={row.academicYear} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4 font-mono font-semibold text-[#0F1F5C]">
                          {row.academicYear}
                        </td>
                        <td className="py-3 px-4 text-center font-mono tabular-nums">{row.totalEvents}</td>
                        <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-[#15803D]">
                          {row.attended}
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-semibold tabular-nums text-[#DC2626]">
                          {row.missed}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}>
                            {row.hasAttendanceData ? `${row.attendancePercentage}%` : 'No data'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Sortable Event-Wise Attendance History */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-wrap items-center justify-between gap-3">
          <div className="font-semibold tracking-[-0.02em] text-[#172033] text-base">
            Event Attendance Records ({filteredAndSortedHistory.length})
          </div>
          <div className="flex items-center gap-2">
            <div className="w-44">
              <ModernSelect
                value={sort.key}
                onChange={(e) => setSort((prev) => ({ ...prev, key: e.target.value }))}
                options={[
                  { value: 'event_date', label: 'Sort: Event Date' },
                  { value: 'title', label: 'Sort: Event Name' },
                  { value: 'academicYear', label: 'Sort: Academic Year' },
                  { value: 'attendanceStatus', label: 'Sort: Status' }
                ]}
              />
            </div>
            <button
              type="button"
              onClick={() => setSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }))}
              className="inline-flex items-center gap-1 h-[42px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold cursor-pointer"
            >
              {sort.dir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#991B1B]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#991B1B]" />}
              {sort.dir === 'asc' ? 'Asc' : 'Desc'}
            </button>
          </div>
        </div>

        {filteredAndSortedHistory.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No Matching Event Records"
            description="Adjust your filters or wait for upcoming unit events."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('title')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]">
                      Event Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('event_date')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]">
                      Date &amp; Year <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Scope &amp; Method</th>
                  <th className="py-3 px-4 text-right">
                    <button type="button" onClick={() => toggleSort('attendanceStatus')} className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]">
                      Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredAndSortedHistory.map((ev) => {
                  const badge =
                    ev.attendanceStatus === 'present'
                      ? { label: 'Present', cls: 'bg-emerald-50 border-emerald-200 text-[#15803D]' }
                      : ev.attendanceStatus === 'absent'
                      ? { label: 'Absent', cls: 'bg-red-50 border-red-200 text-[#DC2626]' }
                      : { label: 'Not Marked', cls: 'bg-amber-50 border-amber-200 text-[#D97706]' };
                  return (
                    <tr key={ev.event_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#172033]">{ev.title}</div>
                        {ev.venue && <div className="text-xs text-[#64748B]">{ev.venue}</div>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-[#475569]">
                        <div>{ev.event_date}</div>
                        <div className="text-[#64748B]">{ev.academicYear}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-semibold">
                          {ev.unit_number || 'ALL UNITS'}
                        </span>
                        {ev.method && (
                          <span className="ml-2 text-[#64748B] uppercase font-mono">{ev.method}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AttendanceReportPage() {
  const { user } = useAuth();

  if (user?.role === 'volunteer') {
    return <VolunteerAttendanceReportView />;
  }

  const isCoordinator = user?.role === 'coordinator';

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: isCoordinator ? `${user?.unit_number} Scope` : 'All NSS Units' },
          { label: 'Percentage-Based Report' }
        ]}
        title="Attendance Report"
        subtitle={
          isCoordinator
            ? `Filter, sort, and export percentage-based attendance reports for ${user?.unit_number}.`
            : 'Comprehensive filtering, sorting, unit comparisons, and event/volunteer percentage attendance analytics.'
        }
      />

      <AttendanceReportSection isCoordinator={isCoordinator} scopedUnit={isCoordinator ? user?.unit_number : null} />
    </div>
  );
}
