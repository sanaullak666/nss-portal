import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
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
import useAutoRefresh from '../hooks/useAutoRefresh';
import EmptyState from './ui/EmptyState';
import GlassModal from './ui/GlassModal';
import ModernDatePicker from './ui/ModernDatePicker';
import ModernSelect from './ui/ModernSelect';
import TableSkeleton from './ui/TableSkeleton';
import { Button } from '@/components/ui/button';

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
      <span className={`absolute text-[13px] font-semibold tabular-nums ${tone.text}`}>
        {hasData ? `${clamped}%` : '0%'}
      </span>
    </div>
  );
}

function compareValues(aVal, bVal, dir = 'desc') {
  const mult = dir === 'asc' ? 1 : -1;
  if (aVal == null && bVal == null) return 0;
  if (aVal == null) return 1;
  if (bVal == null) return -1;
  if (typeof aVal === 'number' && typeof bVal === 'number') {
    return (aVal - bVal) * mult;
  }
  return String(aVal).localeCompare(String(bVal), undefined, { numeric: true }) * mult;
}

function SortIcon({ activeKey, targetKey, dir }) {
  if (activeKey !== targetKey) {
    return <ArrowUpDown className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />;
  }
  return dir === 'asc' ? (
    <ArrowUp className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
  ) : (
    <ArrowDown className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
  );
}

const VOL_SORT_OPTIONS = [
  { value: 'attendancePercentage', label: 'Sort: Attendance %' },
  { value: 'name', label: 'Sort: Volunteer Name' },
  { value: 'reg_code', label: 'Sort: Registration ID' },
  { value: 'unit_number', label: 'Sort: NSS Unit' },
  { value: 'totalEvents', label: 'Sort: Total Events' },
  { value: 'attendedEvents', label: 'Sort: Events Attended' },
  { value: 'missedEvents', label: 'Sort: Events Missed' }
];

const EV_SORT_OPTIONS = [
  { value: 'event_date', label: 'Sort: Event Date' },
  { value: 'title', label: 'Sort: Event Name' },
  { value: 'unit_number', label: 'Sort: NSS Unit' },
  { value: 'expectedVolunteers', label: 'Sort: Eligible Volunteers' },
  { value: 'presentCount', label: 'Sort: Present Count' },
  { value: 'absentCount', label: 'Sort: Absent Count' },
  { value: 'notMarkedCount', label: 'Sort: Not Marked Count' },
  { value: 'attendancePercentage', label: 'Sort: Attendance %' }
];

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
    department: '',
    standing: '',
    eventStatus: '',
    eventId: '',
    volunteerId: '',
    startDate: '',
    endDate: ''
  });
  const [loading, setLoading] = useState(!initialReport);
  const [activeReportTab, setActiveReportTab] = useState('volunteers'); // 'volunteers' | 'events'
  const [volSort, setVolSort] = useState({ key: 'attendancePercentage', dir: 'desc' });
  const [evSort, setEvSort] = useState({ key: 'event_date', dir: 'desc' });

  const [detailModal, setDetailModal] = useState(null); // null | { volunteerRow, loading, history }

  const hasBackendFilters = Boolean(
    filters.search ||
      filters.academicYear ||
      (!isCoordinator && filters.unit) ||
      filters.department ||
      filters.standing ||
      filters.eventId ||
      filters.volunteerId ||
      filters.startDate ||
      filters.endDate
  );
  const hasActiveFilters = hasBackendFilters || Boolean(filters.eventStatus);

  // Sync fresh dashboard auto-refresh payload only when no interactive filter overrides it
  useEffect(() => {
    if (initialReport && !hasBackendFilters) {
      setReport(initialReport);
      setLoading(false);
    }
  }, [initialReport, hasBackendFilters]);

  const fetchFilteredReport = useCallback(
    async (nextFilters, { silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/dashboard/attendance-report', {
          params: {
            search: nextFilters.search || undefined,
            academicYear: nextFilters.academicYear || undefined,
            unit: !isCoordinator && nextFilters.unit ? nextFilters.unit : undefined,
            department: nextFilters.department || undefined,
            standing: nextFilters.standing || undefined,
            eventId: nextFilters.eventId || undefined,
            volunteerId: nextFilters.volunteerId || undefined,
            startDate: nextFilters.startDate || undefined,
            endDate: nextFilters.endDate || undefined
          },
          background: silent
        });
        if (res.data) {
          setReport(res.data);
        }
      } catch {
        // keep existing state cleanly
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isCoordinator]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (hasBackendFilters) {
        fetchFilteredReport(filters);
      } else if (initialReport) {
        setReport(initialReport);
        setLoading(false);
      } else {
        fetchFilteredReport(filters);
      }
    }, filters.search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [filters, hasBackendFilters, fetchFilteredReport, initialReport]);

  useAutoRefresh(
    () => fetchFilteredReport(filters, { silent: true }),
    { enabled: !detailModal && (hasBackendFilters || !initialReport) }
  );

  const resetFilters = () => {
    const cleared = {
      search: '',
      academicYear: '',
      unit: scopedUnit || '',
      department: '',
      standing: '',
      eventStatus: '',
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
    departments: [],
    events: [],
    volunteers: []
  };

  const sortedVolunteerReports = useMemo(() => {
    const list = [...volunteerReports];
    list.sort((a, b) => {
      if (volSort.key === 'attendancePercentage') {
        if (a.hasAttendanceData !== b.hasAttendanceData) return a.hasAttendanceData ? -1 : 1;
      }
      const primary = compareValues(a[volSort.key], b[volSort.key], volSort.dir);
      if (primary !== 0) return primary;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [volunteerReports, volSort]);

  const sortedEventReports = useMemo(() => {
    const filteredByStatus = eventReports.filter((ev) => {
      if (!filters.eventStatus) return true;
      if (filters.eventStatus === 'finalized') return ev.isFinalized;
      if (filters.eventStatus === 'unmarked') return !ev.isFinalized;
      return ev.status === filters.eventStatus;
    });
    const list = [...filteredByStatus];
    list.sort((a, b) => {
      if (evSort.key === 'attendancePercentage') {
        if (a.hasAttendanceData !== b.hasAttendanceData) return a.hasAttendanceData ? -1 : 1;
      }
      const aVal = evSort.key === 'unit_number' ? a.unit_number || 'ALL UNITS' : a[evSort.key];
      const bVal = evSort.key === 'unit_number' ? b.unit_number || 'ALL UNITS' : b[evSort.key];
      const primary = compareValues(aVal, bVal, evSort.dir);
      if (primary !== 0) return primary;
      return b.id - a.id;
    });
    return list;
  }, [eventReports, filters.eventStatus, evSort]);

  const toggleVolSort = (key) => {
    setVolSort((prev) => ({
      key,
      dir: prev.key === key ? (prev.dir === 'desc' ? 'asc' : 'desc') : key === 'name' || key === 'reg_code' || key === 'unit_number' ? 'asc' : 'desc'
    }));
  };

  const toggleEvSort = (key) => {
    setEvSort((prev) => ({
      key,
      dir: prev.key === key ? (prev.dir === 'desc' ? 'asc' : 'desc') : key === 'title' || key === 'unit_number' ? 'asc' : 'desc'
    }));
  };

  const downloadCsvReport = () => {
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    let headers = [];
    let rowsData = [];
    let filename = 'NSS_Attendance_Report.csv';

    if (activeReportTab === 'volunteers') {
      headers = [
        'Volunteer Name',
        'Registration ID',
        'Univ Reg No',
        'NSS Unit',
        'Department',
        'Total Events',
        'Attended',
        'Missed',
        'Not Marked',
        'Attendance %'
      ];
      rowsData = sortedVolunteerReports.map((v) => [
        v.name,
        v.reg_code,
        v.univ_reg_no || '',
        v.unit_number,
        v.department,
        v.totalEvents,
        v.attendedEvents,
        v.missedEvents,
        v.notMarkedEvents,
        v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No attendance data'
      ]);
      filename = `NSS_Volunteer_Attendance_${filters.academicYear || 'All'}.csv`;
    } else {
      headers = [
        'Event Title',
        'Event Date',
        'NSS Unit',
        'Academic Year',
        'Status',
        'Eligible',
        'Present',
        'Absent',
        'Not Marked',
        'Attendance %'
      ];
      rowsData = sortedEventReports.map((ev) => [
        ev.title,
        ev.event_date,
        ev.unit_number || 'ALL UNITS',
        ev.academicYear,
        ev.status,
        ev.expectedVolunteers,
        ev.presentCount,
        ev.absentCount,
        ev.notMarkedCount,
        ev.hasAttendanceData ? `${ev.attendancePercentage}%` : 'No attendance data'
      ]);
      filename = `NSS_Event_Attendance_${filters.academicYear || 'All'}.csv`;
    }

    const csv = [headers, ...rowsData].map((r) => r.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const overallTone = getAttendanceTone(
    summary.overallAttendancePercentage,
    summary.hasAttendanceData
  );

  return (
    <div className="space-y-6">
      {/* OVERALL ATTENDANCE SUMMARY KPI CARDS (Displayed First) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 sm:p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex items-center justify-between gap-2 col-span-2 md:col-span-1 xl:col-span-2">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-[#646D67]">Overall Attendance %</div>
            <div className={`text-2xl font-semibold tracking-[-0.03em] tabular-nums mt-1 ${overallTone.text}`}>
              {summary.hasAttendanceData
                ? `${summary.overallAttendancePercentage}%`
                : 'No attendance data'}
            </div>
            <div className="text-[13px] font-medium text-[#646D67] mt-0.5 tabular-nums">
              {summary.totalAttendedInstances} / {summary.totalAttendanceRecords} finalized marks
            </div>
          </div>
          <CircularGauge
            percentage={summary.overallAttendancePercentage}
            hasData={summary.hasAttendanceData}
            size={64}
          />
        </div>

        <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#991B1B] via-[#7F1D1D] to-[#450A0A] text-white p-4 sm:p-5 shadow-[0_14px_30px_-14px_rgba(153,27,27,0.55)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_100%_100%,rgba(248,113,113,0.22),transparent_60%)]"
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-red-100">Events Conducted</span>
            <CalendarDays className="w-4 h-4 text-white/85 shrink-0" />
          </div>
          <div className="relative text-2xl font-semibold tracking-[-0.03em] tabular-nums text-white mt-1.5">
            {summary.totalEventsConducted}
          </div>
          <div className="relative text-[13px] font-medium text-red-100/90 mt-0.5 tabular-nums">
            {summary.totalVolunteers} volunteer{summary.totalVolunteers === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 sm:p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#646D67]">Finalized Records</span>
            <Filter className="w-4 h-4 text-[#0F1F5C] shrink-0" />
          </div>
          <div className="text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[#172033] mt-1.5">
            {summary.totalAttendanceRecords}
          </div>
          <div className="text-[13px] font-medium text-[#D97706] mt-0.5 tabular-nums">
            {summary.totalUnmarkedInstances} unmarked excluded
          </div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 sm:p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#646D67]">Attended Instances</span>
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          </div>
          <div className="text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[#15803D] mt-1.5">
            {summary.totalAttendedInstances}
          </div>
          <div className="text-[13px] font-medium text-[#646D67] mt-0.5">Verified PRESENT</div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-4 sm:p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#646D67]">Missed Instances</span>
            <XCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
          </div>
          <div className="text-2xl font-semibold tracking-[-0.03em] tabular-nums text-[#DC2626] mt-1.5">
            {summary.totalMissedInstances}
          </div>
          <div className="text-[13px] font-medium text-[#646D67] mt-0.5">Finalized ABSENT</div>
        </div>
      </div>

      {/* SECTION HEADER & GLOBAL INTERACTIVE FILTERS */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[13px] font-medium uppercase tracking-wider text-[#991B1B]">
              <ClipboardCheck className="w-3.5 h-3.5" /> Filter Attendance Report
            </div>
            <h2 className="text-[20px] font-semibold text-[#172033] mt-0.5">
              {isCoordinator
                ? `${scopedUnit || 'Unit'} Event & Volunteer Attendance Report`
                : 'University-Wide Attendance Percentage Report'}
            </h2>
            <p className="text-[13px] font-medium text-[#64748B] mt-0.5">
              Calculated from finalized event attendance counts: (Attended Events / Finalized
              Eligible Events) &times; 100. Unmarked/open events are excluded from absences.
            </p>
          </div>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={resetFilters}
              className="gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </Button>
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
              className="w-full h-[46px] rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B] pl-9 pr-3 text-[16px] sm:text-[15px] text-[#172033] placeholder-[#64748B]"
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
            <div className="h-[46px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 flex items-center justify-between text-[13px] font-medium text-[#0F1F5C]">
              <span className="text-[#64748B]">Assigned Unit</span>
              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF]">{scopedUnit}</span>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <ModernSelect
            highlightActive
            searchable
            value={filters.department}
            onChange={(e) => setFilters((prev) => ({ ...prev, department: e.target.value }))}
            options={[
              { value: '', label: 'All Departments' },
              ...(filterOptions.departments || []).map((d) => ({ value: d, label: d }))
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.standing}
            onChange={(e) => setFilters((prev) => ({ ...prev, standing: e.target.value }))}
            options={[
              { value: '', label: 'All Attendance Standing' },
              { value: 'good', label: 'Good Standing (>= 75%)' },
              { value: 'moderate', label: 'Moderate (50% - 74.9%)' },
              { value: 'low', label: 'Low Attendance (< 50%)' },
              { value: 'no_data', label: 'No Attendance Data' }
            ]}
          />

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

          <ModernSelect
            highlightActive
            value={filters.eventStatus}
            onChange={(e) => setFilters((prev) => ({ ...prev, eventStatus: e.target.value }))}
            options={[
              { value: '', label: 'All Event States' },
              { value: 'finalized', label: 'Finalized Events Only' },
              { value: 'unmarked', label: 'Open / Unmarked Only' }
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

      {/* ATTENDANCE CHARTS: UNIT COMPARISON BAR + CHRONOLOGICAL TREND LINE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-[17px] font-semibold text-[#172033] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0F1F5C]" />
                {isCoordinator ? 'Unit Attendance Percentage' : 'Unit-Wise Attendance Comparison'}
              </h3>
              <p className="text-[13px] font-medium text-[#64748B] mt-0.5">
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

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#172033] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#991B1B]" /> Attendance Trend Over Time
              </h3>
              <p className="text-[13px] font-medium text-[#64748B] mt-0.5">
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
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#ECEEEB] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[#F5F6F5] border border-[#E3E7E4]">
            <button
              type="button"
              onClick={() => setActiveReportTab('volunteers')}
              className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                activeReportTab === 'volunteers'
                  ? 'bg-[#172033] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#172033]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Volunteer-Wise Report ({sortedVolunteerReports.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveReportTab('events')}
              className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] sm:min-h-[36px] rounded-full text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-all ${
                activeReportTab === 'events'
                  ? 'bg-[#172033] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#172033]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Event-Wise Report ({sortedEventReports.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loading && (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#64748B]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating...
              </span>
            )}

            <div className="w-48">
              <ModernSelect
                value={activeReportTab === 'volunteers' ? volSort.key : evSort.key}
                onChange={(e) => {
                  const key = e.target.value;
                  if (activeReportTab === 'volunteers') {
                    setVolSort((prev) => ({ ...prev, key }));
                  } else {
                    setEvSort((prev) => ({ ...prev, key }));
                  }
                }}
                options={activeReportTab === 'volunteers' ? VOL_SORT_OPTIONS : EV_SORT_OPTIONS}
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                if (activeReportTab === 'volunteers') {
                  setVolSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }));
                } else {
                  setEvSort((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc' }));
                }
              }}
              className="gap-1"
              title="Toggle sort direction"
            >
              {(activeReportTab === 'volunteers' ? volSort.dir : evSort.dir) === 'asc' ? (
                <>
                  <ArrowUp className="w-3.5 h-3.5 text-[#991B1B]" /> Asc
                </>
              ) : (
                <>
                  <ArrowDown className="w-3.5 h-3.5 text-[#991B1B]" /> Desc
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={downloadCsvReport}
              disabled={
                activeReportTab === 'volunteers'
                  ? sortedVolunteerReports.length === 0
                  : sortedEventReports.length === 0
              }
              className="gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          </div>
        </div>

        {/* TAB A: VOLUNTEER-WISE REPORT */}
        {activeReportTab === 'volunteers' && (
          <>
            {loading ? (
              <TableSkeleton rows={5} columns={6} />
            ) : sortedVolunteerReports.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No Volunteer Attendance Records"
                description="No volunteers matched the selected filters."
              />
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {sortedVolunteerReports.map((v) => {
                    const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                    return (
                      <div key={v.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[15px] text-[#172033]">{v.name}</div>
                            <div className="text-[13px] font-medium text-[#64748B]">
                              <span className="font-mono">{v.reg_code}</span>
                              {v.univ_reg_no ? ` · ${v.univ_reg_no}` : ''}
                              {' · '}
                              {v.unit_number}
                            </div>
                            <div className="text-[13px] font-medium text-[#64748B] truncate">{v.department}</div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-full text-[13px] font-medium tabular-nums border whitespace-nowrap ${tone.bg} ${tone.text} ${tone.border}`}
                          >
                            {v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No data'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-2.5 text-[13px] font-medium tabular-nums">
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
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openVolunteerDetails(v)}
                            className="gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-[15px] border-collapse">
                    <thead>
                      <tr className="bg-[#F5F6F5] border-b border-[#ECEEEB] text-[13px] font-medium text-[#646D67]">
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('name')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Volunteer <SortIcon activeKey={volSort.key} targetKey="name" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('unit_number')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            NSS Unit <SortIcon activeKey={volSort.key} targetKey="unit_number" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('totalEvents')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Total Events <SortIcon activeKey={volSort.key} targetKey="totalEvents" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('attendedEvents')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Attended <SortIcon activeKey={volSort.key} targetKey="attendedEvents" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('missedEvents')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Missed <SortIcon activeKey={volSort.key} targetKey="missedEvents" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleVolSort('attendancePercentage')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Attendance % <SortIcon activeKey={volSort.key} targetKey="attendancePercentage" dir={volSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {sortedVolunteerReports.map((v) => {
                        const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                        return (
                          <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-medium text-[#172033]">{v.name}</div>
                              <div className="text-[13px] font-medium text-[#64748B]">
                                <span className="font-mono">{v.reg_code}</span>
                                {v.univ_reg_no ? ` · ${v.univ_reg_no}` : ''}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-[13px] font-medium">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">
                                {v.unit_number}
                              </span>
                              <div className="text-[#64748B] mt-0.5">{v.department}</div>
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#172033]">
                              {v.totalEvents}
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#15803D]">
                              {v.attendedEvents}
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#DC2626]">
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
                                  className={`px-2 py-0.5 rounded-full text-[13px] font-medium tabular-nums border whitespace-nowrap ${tone.bg} ${tone.text} ${tone.border}`}
                                >
                                  {v.hasAttendanceData
                                    ? `${v.attendancePercentage}%`
                                    : 'No data'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => openVolunteerDetails(v)}
                                className="gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" /> View
                              </Button>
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
            ) : sortedEventReports.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No Event Attendance Data"
                description="Events matching your filters will appear here once created or conducted."
              />
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {sortedEventReports.map((ev) => {
                    const tone = getAttendanceTone(ev.attendancePercentage, ev.hasAttendanceData);
                    return (
                      <div key={ev.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[15px] text-[#172033]">{ev.title}</div>
                            <div className="text-[13px] font-medium text-[#64748B] tabular-nums">
                              {ev.event_date} &middot; {ev.unit_number || 'ALL UNITS'} &middot;{' '}
                              {ev.academicYear}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-full text-[13px] font-medium tabular-nums border whitespace-nowrap ${tone.bg} ${tone.text} ${tone.border}`}
                          >
                            {ev.hasAttendanceData ? `${ev.attendancePercentage}%` : 'Pending'}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-center bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-2 text-[13px] font-medium tabular-nums">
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
                  <table className="w-full text-left text-[15px] border-collapse">
                    <thead>
                      <tr className="bg-[#F5F6F5] border-b border-[#ECEEEB] text-[13px] font-medium text-[#646D67]">
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('event_date')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Event Name &amp; Date <SortIcon activeKey={evSort.key} targetKey="event_date" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('unit_number')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Unit / Year <SortIcon activeKey={evSort.key} targetKey="unit_number" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('expectedVolunteers')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Eligible <SortIcon activeKey={evSort.key} targetKey="expectedVolunteers" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('presentCount')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Present <SortIcon activeKey={evSort.key} targetKey="presentCount" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('absentCount')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Absent <SortIcon activeKey={evSort.key} targetKey="absentCount" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('notMarkedCount')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Not Marked <SortIcon activeKey={evSort.key} targetKey="notMarkedCount" dir={evSort.dir} />
                          </button>
                        </th>
                        <th className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleEvSort('attendancePercentage')}
                            className="inline-flex items-center gap-1 cursor-pointer hover:text-[#172033]"
                          >
                            Attendance % <SortIcon activeKey={evSort.key} targetKey="attendancePercentage" dir={evSort.dir} />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {sortedEventReports.map((ev) => {
                        const tone = getAttendanceTone(ev.attendancePercentage, ev.hasAttendanceData);
                        return (
                          <tr key={ev.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-medium text-[#172033]">{ev.title}</div>
                              <div className="text-[13px] font-medium text-[#64748B] tabular-nums">
                                {ev.event_date} &middot;{' '}
                                <span className="capitalize">{ev.status}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-[13px] font-medium">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C]">
                                {ev.unit_number || 'ALL UNITS'}
                              </span>
                              <div className="text-[#64748B] mt-0.5">{ev.academicYear}</div>
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#172033]">
                              {ev.expectedVolunteers}
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#15803D]">
                              {ev.presentCount}
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#DC2626]">
                              {ev.absentCount}
                            </td>
                            <td className="py-3.5 px-4 text-center tabular-nums text-[#D97706]">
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
                                  className={`px-2 py-0.5 rounded-full text-[13px] font-medium tabular-nums border whitespace-nowrap ${tone.bg} ${tone.text} ${tone.border}`}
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
      <GlassModal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal?.volunteerRow?.name || 'Volunteer Attendance Details'}
        subtitle={
          detailModal?.volunteerRow
            ? `${detailModal.volunteerRow.reg_code} · ${detailModal.volunteerRow.unit_number} · ${detailModal.volunteerRow.department}`
            : ''
        }
        size="2xl"
      >
        {detailModal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                <div className="text-[13px] font-medium text-[#64748B]">Finalized Events</div>
                <div className="text-xl font-bold tabular-nums text-[#172033]">
                  {detailModal.volunteerRow?.totalEvents ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-[13px] font-medium text-[#15803D]">Attended</div>
                <div className="text-xl font-bold tabular-nums text-[#15803D]">
                  {detailModal.volunteerRow?.attendedEvents ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-red-50 border border-red-200 p-3">
                <div className="text-[13px] font-medium text-[#DC2626]">Missed</div>
                <div className="text-xl font-bold tabular-nums text-[#DC2626]">
                  {detailModal.volunteerRow?.missedEvents ?? 0}
                </div>
              </div>
              <div className="rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] p-3">
                <div className="text-[13px] font-medium text-[#0F1F5C]">Attendance %</div>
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
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#172033] text-[15px]">{item.title}</div>
                        <div className="text-[13px] font-medium text-[#64748B] tabular-nums mt-0.5">
                          {item.event_date} &middot; {item.unit_number || 'ALL UNITS'} &middot;{' '}
                          {item.academicYear}
                          {item.method ? ` · ${item.method.toUpperCase()}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium border whitespace-nowrap ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </GlassModal>
    </div>
  );
}
