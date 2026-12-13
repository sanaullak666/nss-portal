import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Filter,
  Loader2,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
  X,
  XCircle
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import api from '../api/client';
import EmptyState from './ui/EmptyState';
import ModernDatePicker from './ui/ModernDatePicker';
import ModernSelect from './ui/ModernSelect';
import TableSkeleton from './ui/TableSkeleton';

export function getAttendanceTone(percentage, hasData = true) {
  if (!hasData) {
    return {
      text: 'text-[#64748B]',
      bg: 'bg-slate-100',
      border: 'border-[#E2E8F0]',
      bar: 'bg-slate-400',
      stroke: '#64748B',
      label: 'No attendance data'
    };
  }
  if (percentage >= 75) {
    return {
      text: 'text-[#15803D]',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      bar: 'bg-[#15803D]',
      stroke: '#15803D',
      label: 'Good Standing'
    };
  }
  if (percentage >= 50) {
    return {
      text: 'text-[#D97706]',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      bar: 'bg-[#D97706]',
      stroke: '#D97706',
      label: 'Moderate'
    };
  }
  return {
    text: 'text-[#DC2626]',
    bg: 'bg-red-50',
    border: 'border-red-200',
    bar: 'bg-[#DC2626]',
    stroke: '#DC2626',
    label: 'Low Attendance'
  };
}

export function CircularGauge({ percentage, hasData = true, size = 68, strokeWidth = 6 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = hasData ? Math.max(0, Math.min(100, Number(percentage) || 0)) : 0;
  const offset = circumference - (clamped / 100) * circumference;
  const tone = getAttendanceTone(clamped, hasData);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className={`absolute text-xs font-bold font-mono tabular-nums ${tone.text}`}>
        {hasData ? `${clamped}%` : '0%'}
      </span>
    </div>
  );
}

const EVENT_STATUS_BADGES = {
  present: {
    label: 'Present',
    cls: 'bg-emerald-50 text-[#15803D] border-emerald-200'
  },
  absent: {
    label: 'Absent',
    cls: 'bg-red-50 text-[#DC2626] border-red-200'
  },
  not_marked: {
    label: 'Not Marked',
    cls: 'bg-amber-50 text-[#D97706] border-amber-200'
  }
};

export default function AttendanceReportSection({
  initialReport = null,
  isCoordinator = false,
  scopedUnit = null
}) {
  const [report, setReport] = useState(initialReport);
  const [filters, setFilters] = useState({
    search: '',
    academicYear: '',
    unit: scopedUnit || '',
    eventId: '',
    volunteerId: '',
    startDate: '',
    endDate: ''
  });
  const [loading, setLoading] = useState(!initialReport);
  const [activeReportTab, setActiveReportTab] = useState('volunteers'); // 'volunteers' | 'events'

  const [detailModal, setDetailModal] = useState(null); // null | { volunteerRow, loading, history }

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.academicYear ||
      (!isCoordinator && filters.unit) ||
      filters.eventId ||
      filters.volunteerId ||
      filters.startDate ||
      filters.endDate
  );

  // Sync fresh dashboard auto-refresh payload only when no interactive filter overrides it
  useEffect(() => {
    if (initialReport && !hasActiveFilters) {
      setReport(initialReport);
      setLoading(false);
    }
  }, [initialReport, hasActiveFilters]);

  const fetchFilteredReport = useCallback(async (nextFilters) => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/attendance-report', {
        params: {
          search: nextFilters.search || undefined,
          academicYear: nextFilters.academicYear || undefined,
          unit: !isCoordinator && nextFilters.unit ? nextFilters.unit : undefined,
          eventId: nextFilters.eventId || undefined,
          volunteerId: nextFilters.volunteerId || undefined,
          startDate: nextFilters.startDate || undefined,
          endDate: nextFilters.endDate || undefined
        }
      });
      if (res.data) {
        setReport(res.data);
      }
    } catch {
      // keep existing state cleanly
    } finally {
      setLoading(false);
    }
  }, [isCoordinator]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (hasActiveFilters) {
        fetchFilteredReport(filters);
      } else if (initialReport) {
        setReport(initialReport);
        setLoading(false);
      } else {
        fetchFilteredReport(filters);
      }
    }, filters.search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [filters, hasActiveFilters, fetchFilteredReport, initialReport]);

  const resetFilters = () => {
    const cleared = {
      search: '',
      academicYear: '',
      unit: scopedUnit || '',
      eventId: '',
      volunteerId: '',
      startDate: '',
      endDate: ''
    };
    setFilters(cleared);
  };

  const openVolunteerDetails = async (volRow) => {
    setDetailModal({ volunteerRow: volRow, loading: true, history: [] });
    try {
      const res = await api.get('/dashboard/attendance-report', {
        params: {
          volunteerId: volRow.id,
          academicYear: filters.academicYear || undefined,
          unit: !isCoordinator && filters.unit ? filters.unit : undefined,
          eventId: filters.eventId || undefined,
          startDate: filters.startDate || undefined,
          endDate: filters.endDate || undefined
        }
      });
      const matched = res.data?.volunteerReports?.[0] || volRow;
      setDetailModal({
        volunteerRow: matched,
        loading: false,
        history: matched?.history || []
      });
    } catch {
      setDetailModal((prev) => (prev ? { ...prev, loading: false } : null));
    }
  };

  const summary = report?.summary || {
    totalEventsConducted: 0,
    totalVolunteers: 0,
    totalAttendanceRecords: 0,
    totalAttendedInstances: 0,
    totalMissedInstances: 0,
    totalUnmarkedInstances: 0,
    overallAttendancePercentage: 0,
    hasAttendanceData: false
  };
  const volunteerReports = report?.volunteerReports || [];
  const eventReports = report?.eventReports || [];
  const unitComparisons = report?.unitComparisons || [];
  const attendanceTrend = report?.attendanceTrend || [];
  const filterOptions = report?.filterOptions || {
    academicYears: [],
    units: [],
    events: [],
    volunteers: []
  };

  const overallTone = getAttendanceTone(
    summary.overallAttendancePercentage,
    summary.hasAttendanceData
  );

  return (
    <div className="space-y-6">
      {/* SECTION HEADER & GLOBAL INTERACTIVE FILTERS */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#991B1B]">
              <ClipboardCheck className="w-3.5 h-3.5" /> Percentage-Based Attendance Analytics
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#172033] mt-0.5">
              {isCoordinator
                ? `${scopedUnit || 'Unit'} Event & Volunteer Attendance Report`
                : 'University-Wide Attendance Percentage Report'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Calculated from finalized event attendance counts: (Attended Events / Finalized
              Eligible Events) &times; 100. Unmarked/open events are excluded from absences.
            </p>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#475569] cursor-pointer shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          )}
        </div>

        {/* Multi-criteria Filter Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={1.6} />
            <input
              type="text"
              placeholder="Search name or Reg ID..."
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              className="w-full h-[46px] rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B] pl-9 pr-3 text-sm text-[#172033] placeholder-[#64748B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={filters.academicYear}
            onChange={(e) => setFilters((prev) => ({ ...prev, academicYear: e.target.value }))}
            options={[
              { value: '', label: 'All Academic Years' },
              ...filterOptions.academicYears.map((ay) => ({
                value: ay,
                label: `Academic Year ${ay}`
              }))
            ]}
          />

          {!isCoordinator ? (
            <ModernSelect
              highlightActive
              value={filters.unit}
              onChange={(e) => setFilters((prev) => ({ ...prev, unit: e.target.value }))}
              options={[
                { value: '', label: 'All NSS Units' },
                ...filterOptions.units.map((u) => ({ value: u, label: u }))
              ]}
            />
          ) : (
            <div className="h-[46px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 flex items-center justify-between text-xs font-semibold text-[#0F1F5C]">
              <span className="text-[#64748B] font-medium">Assigned Unit</span>
              <span className="font-mono px-2 py-0.5 rounded-md bg-[#EEF2FF]">{scopedUnit}</span>
            </div>
          )}

          <ModernSelect
            highlightActive
            searchable
            value={filters.eventId}
            onChange={(e) => setFilters((prev) => ({ ...prev, eventId: e.target.value }))}
            options={[
              { value: '', label: 'All Events' },
              ...filterOptions.events.map((ev) => ({
                value: String(ev.id),
                label: `${ev.title} (${ev.event_date})`
              }))
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ModernSelect
            highlightActive
            searchable
            value={filters.volunteerId}
            onChange={(e) => setFilters((prev) => ({ ...prev, volunteerId: e.target.value }))}
            options={[
              { value: '', label: 'All Volunteers' },
              ...filterOptions.volunteers.map((v) => ({
                value: String(v.id),
                label: `${v.name} (${v.reg_code} · ${v.unit_number})`
              }))
            ]}
          />

          <ModernDatePicker
            id="att_start_date"
            name="startDate"
            label="From Date (Optional)"
            minDate="2020-01-01"
            value={filters.startDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))}
          />

          <ModernDatePicker
            id="att_end_date"
            name="endDate"
            label="To Date (Optional)"
            minDate="2020-01-01"
            value={filters.endDate}
            onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))}
          />
        </div>
      </div>

      {/* OVERALL ATTENDANCE SUMMARY KPI CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-center justify-between gap-2 col-span-2 md:col-span-1 xl:col-span-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#64748B]">Overall Attendance %</div>
            <div className={`text-2xl font-bold tabular-nums mt-1 ${overallTone.text}`}>
              {summary.hasAttendanceData
                ? `${summary.overallAttendancePercentage}%`
                : 'No attendance data'}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {summary.totalAttendedInstances} / {summary.totalAttendanceRecords} finalized marks
            </div>
          </div>
          <CircularGauge
            percentage={summary.overallAttendancePercentage}
            hasData={summary.hasAttendanceData}
            size={64}
          />
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Events Conducted</span>
            <CalendarDays className="w-4 h-4 text-[#2563EB] shrink-0" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#172033] mt-1.5">
            {summary.totalEventsConducted}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
            {summary.totalVolunteers} volunteer{summary.totalVolunteers === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Finalized Records</span>
            <Filter className="w-4 h-4 text-[#0F1F5C] shrink-0" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#172033] mt-1.5">
            {summary.totalAttendanceRecords}
          </div>
          <div className="text-[11px] text-[#D97706] mt-0.5 tabular-nums">
            {summary.totalUnmarkedInstances} unmarked excluded
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Attended Instances</span>
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#15803D] mt-1.5">
            {summary.totalAttendedInstances}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Verified PRESENT</div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Missed Instances</span>
            <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#DC2626] mt-1.5">
            {summary.totalMissedInstances}
          </div>
          <div className="text-[11px] text-[#64748B] mt-0.5">Finalized ABSENT</div>
        </div>
      </div>

      {/* ATTENDANCE CHARTS: UNIT COMPARISON BAR + CHRONOLOGICAL TREND LINE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#172033] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0F1F5C]" />
                {isCoordinator ? 'Unit Attendance Percentage' : 'Unit-Wise Attendance Comparison'}
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Percentage of finalized eligible event attendance by unit
              </p>
            </div>
          </div>
          <div className="h-64">
            {unitComparisons.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title="No Unit Attendance Data"
                description="Unit attendance percentages appear once events are finalized."
                className="h-full py-4"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={unitComparisons}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis
                    dataKey="unit_number"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val, name, item) => [
                      `${val}% (${item.payload.attendedInstances} / ${
                        item.payload.attendedInstances + item.payload.missedInstances
                      })`,
                      'Attendance %'
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="attendancePercentage"
                    name="Attendance %"
                    radius={[6, 6, 0, 0]}
                  >
                    {unitComparisons.map((entry) => {
                      const fill = !entry.hasAttendanceData
                        ? '#94A3B8'
                        : entry.attendancePercentage >= 75
                        ? '#15803D'
                        : entry.attendancePercentage >= 50
                        ? '#D97706'
                        : '#DC2626';
                      return <Cell key={entry.unit_number} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#172033] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#991B1B]" /> Attendance Trend Over Time
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Chronological attendance % across finalized events
              </p>
            </div>
          </div>
          <div className="h-64">
            {attendanceTrend.length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="No Trend Data Yet"
                description="Finalized event attendance trends will render here chronologically."
                className="h-full py-4"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attendanceTrend}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val, _name, item) => [
                      `${val}% (${item.payload.presentCount}/${item.payload.finalizedCount} present)`,
                      item.payload.title
                    ]}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.event_date || label
                    }
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                      fontSize: '12px'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="attendancePercentage"
                    name="Event Attendance %"
                    stroke="#0F1F5C"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#991B1B', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* VOLUNTEER-WISE & EVENT-WISE TABLES */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveReportTab('volunteers')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                activeReportTab === 'volunteers'
                  ? 'bg-[#991B1B] text-white'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#172033]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Volunteer-Wise Report ({volunteerReports.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveReportTab('events')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                activeReportTab === 'events'
                  ? 'bg-[#991B1B] text-white'
                  : 'bg-[#F8FAFC] text-[#475569] hover:text-[#172033]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Event-Wise Report ({eventReports.length})
            </button>
          </div>

          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating report...
            </span>
          )}
        </div>

        {/* TAB A: VOLUNTEER-WISE REPORT */}
        {activeReportTab === 'volunteers' && (
          <>
            {loading ? (
              <TableSkeleton rows={5} columns={6} />
            ) : volunteerReports.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No Volunteer Attendance Records"
                description="No volunteers matched the selected filters."
              />
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {volunteerReports.map((v) => {
                    const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                    return (
                      <div key={v.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[#172033]">{v.name}</div>
                            <div className="text-xs font-mono text-[#64748B]">
                              {v.reg_code} &middot; {v.unit_number}
                            </div>
                            <div className="text-xs text-[#64748B] truncate">{v.department}</div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                          >
                            {v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No data'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-2.5 text-xs tabular-nums">
                          <div>
                            <span className="text-[#64748B] block">Total</span>
                            <strong className="text-[#172033]">{v.totalEvents}</strong>
                          </div>
                          <div>
                            <span className="text-[#15803D] block">Attended</span>
                            <strong className="text-[#15803D]">{v.attendedEvents}</strong>
                          </div>
                          <div>
                            <span className="text-[#DC2626] block">Missed</span>
                            <strong className="text-[#DC2626]">{v.missedEvents}</strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${tone.bar}`}
                              style={{ width: `${v.hasAttendanceData ? v.attendancePercentage : 0}%` }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => openVolunteerDetails(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F1F5C] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                        <th className="py-3 px-4">Volunteer</th>
                        <th className="py-3 px-4">NSS Unit</th>
                        <th className="py-3 px-4 text-center">Total Events</th>
                        <th className="py-3 px-4 text-center">Attended</th>
                        <th className="py-3 px-4 text-center">Missed</th>
                        <th className="py-3 px-4">Attendance %</th>
                        <th className="py-3 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {volunteerReports.map((v) => {
                        const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                        return (
                          <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#172033]">{v.name}</div>
                              <div className="text-xs font-mono text-[#64748B]">
                                {v.reg_code}
                                {v.univ_reg_no ? ` · ${v.univ_reg_no}` : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-semibold">
                                {v.unit_number}
                              </span>
                              <div className="text-[#64748B] mt-0.5">{v.department}</div>
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#172033]">
                              {v.totalEvents}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#15803D]">
                              {v.attendedEvents}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#DC2626]">
                              {v.missedEvents}
                            </td>
                            <td className="py-3.5 px-4 min-w-[170px]">
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${tone.bar}`}
                                    style={{
                                      width: `${v.hasAttendanceData ? v.attendancePercentage : 0}%`
                                    }}
                                  />
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                                >
                                  {v.hasAttendanceData
                                    ? `${v.attendancePercentage}%`
                                    : 'No data'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openVolunteerDetails(v)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-white text-xs font-semibold text-[#0F1F5C] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" /> View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {/* TAB B: EVENT-WISE ATTENDANCE REPORT (Section 4) */}
        {activeReportTab === 'events' && (
          <>
            {loading ? (
              <TableSkeleton rows={5} columns={7} />
            ) : eventReports.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No Event Attendance Data"
                description="Events matching your filters will appear here once created or conducted."
              />
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {eventReports.map((ev) => {
                    const tone = getAttendanceTone(ev.attendancePercentage, ev.hasAttendanceData);
                    return (
                      <div key={ev.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[#172033]">{ev.title}</div>
                            <div className="text-xs text-[#64748B] font-mono tabular-nums">
                              {ev.event_date} &middot; {ev.unit_number || 'ALL UNITS'} &middot;{' '}
                              {ev.academicYear}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                          >
                            {ev.hasAttendanceData ? `${ev.attendancePercentage}%` : 'Pending'}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-center bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-2 text-[11px] tabular-nums">
                          <div>
                            <span className="text-[#64748B] block">Eligible</span>
                            <strong className="text-[#172033]">{ev.expectedVolunteers}</strong>
                          </div>
                          <div>
                            <span className="text-[#15803D] block">Present</span>
                            <strong className="text-[#15803D]">{ev.presentCount}</strong>
                          </div>
                          <div>
                            <span className="text-[#DC2626] block">Absent</span>
                            <strong className="text-[#DC2626]">{ev.absentCount}</strong>
                          </div>
                          <div>
                            <span className="text-[#D97706] block">Unmarked</span>
                            <strong className="text-[#D97706]">{ev.notMarkedCount}</strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                        <th className="py-3 px-4">Event Name &amp; Date</th>
                        <th className="py-3 px-4">Unit / Year</th>
                        <th className="py-3 px-4 text-center">Eligible</th>
                        <th className="py-3 px-4 text-center">Present</th>
                        <th className="py-3 px-4 text-center">Absent</th>
                        <th className="py-3 px-4 text-center">Not Marked</th>
                        <th className="py-3 px-4">Attendance % (Finalized)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {eventReports.map((ev) => {
                        const tone = getAttendanceTone(ev.attendancePercentage, ev.hasAttendanceData);
                        return (
                          <tr key={ev.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#172033]">{ev.title}</div>
                              <div className="text-xs text-[#64748B] font-mono tabular-nums">
                                {ev.event_date} &middot;{' '}
                                <span className="capitalize">{ev.status}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-semibold">
                                {ev.unit_number || 'ALL UNITS'}
                              </span>
                              <div className="text-[#64748B] font-mono mt-0.5">{ev.academicYear}</div>
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono tabular-nums text-[#172033]">
                              {ev.expectedVolunteers}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#15803D]">
                              {ev.presentCount}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#DC2626]">
                              {ev.absentCount}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono font-semibold tabular-nums text-[#D97706]">
                              {ev.notMarkedCount}
                            </td>
                            <td className="py-3.5 px-4 min-w-[180px]">
                              <div className="flex items-center gap-2.5">
                                <div className="flex-1 h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${tone.bar}`}
                                    style={{
                                      width: `${ev.hasAttendanceData ? ev.attendancePercentage : 0}%`
                                    }}
                                  />
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                                >
                                  {ev.hasAttendanceData
                                    ? `${ev.attendancePercentage}%`
                                    : 'No data'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* VOLUNTEER ATTENDANCE DETAIL MODAL */}
      {detailModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDetailModal(null)}
        >
          <div
            className="nss-modal-enter bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col shadow-[0_20px_48px_-8px_rgba(15,23,42,0.22)] border border-[#E2E8F0] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3 bg-[#F8FAFC]">
              <div>
                <h3 className="text-base font-bold text-[#172033]">
                  {detailModal.volunteerRow?.name}
                </h3>
                <p className="text-xs text-[#64748B] font-mono mt-0.5">
                  {detailModal.volunteerRow?.reg_code} &middot;{' '}
                  {detailModal.volunteerRow?.unit_number} &middot;{' '}
                  {detailModal.volunteerRow?.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-white cursor-pointer"
                aria-label="Close volunteer detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                  <div className="text-[11px] font-semibold text-[#64748B]">Finalized Events</div>
                  <div className="text-xl font-bold tabular-nums text-[#172033]">
                    {detailModal.volunteerRow?.totalEvents ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                  <div className="text-[11px] font-semibold text-[#15803D]">Attended</div>
                  <div className="text-xl font-bold tabular-nums text-[#15803D]">
                    {detailModal.volunteerRow?.attendedEvents ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-red-50 border border-red-200 p-3">
                  <div className="text-[11px] font-semibold text-[#DC2626]">Missed</div>
                  <div className="text-xl font-bold tabular-nums text-[#DC2626]">
                    {detailModal.volunteerRow?.missedEvents ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] p-3">
                  <div className="text-[11px] font-semibold text-[#0F1F5C]">Attendance %</div>
                  <div className="text-xl font-bold tabular-nums text-[#0F1F5C]">
                    {detailModal.volunteerRow?.hasAttendanceData
                      ? `${detailModal.volunteerRow.attendancePercentage}%`
                      : 'No data'}
                  </div>
                </div>
              </div>

              {detailModal.loading ? (
                <TableSkeleton rows={4} columns={3} />
              ) : detailModal.history.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No Event History"
                  description="No eligible conducted events found for this volunteer in the current filter."
                />
              ) : (
                <div className="border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
                  {detailModal.history.map((item) => {
                    const badge =
                      EVENT_STATUS_BADGES[item.attendanceStatus] ||
                      EVENT_STATUS_BADGES.not_marked;
                    return (
                      <div
                        key={item.event_id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#172033] text-sm">{item.title}</div>
                          <div className="text-[#64748B] font-mono tabular-nums mt-0.5">
                            {item.event_date} &middot; {item.unit_number || 'ALL UNITS'} &middot;{' '}
                            {item.academicYear}
                            {item.method ? ` · ${item.method.toUpperCase()}` : ''}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
