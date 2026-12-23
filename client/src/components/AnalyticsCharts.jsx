import { Award, CalendarDays } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { getAttendanceTone } from './AttendanceReportSection';
import EmptyState from './ui/EmptyState';

const SELECTION_TONES = {
  Selected: 'bg-emerald-600',
  Active: 'bg-[#0F1F5C]',
  Rejected: 'bg-red-600'
};

export default function AnalyticsCharts({ data }) {
  const {
    registrationsPerUnit = [],
    selectedVsRejected = [],
    eventsPerMonth = [],
    attendanceReport = {}
  } = data || {};

  const unitMetrics = attendanceReport?.unitComparisons || [];
  const topAttendanceVolunteers = (attendanceReport?.volunteerReports || []).slice(0, 10);

  const totalSelection = selectedVsRejected.reduce((sum, item) => sum + Number(item.value || 0), 0);

  return (
    <div className="space-y-6">
      {/* Primary Lead Chart + Selection Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
              Active Volunteers &amp; Conducted Events by Unit
            </h2>
            <span className="text-xs text-[#646D67]">Event-count participation totals</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={unitMetrics}>
                <CartesianGrid vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="volunteers" name="Active Volunteers" fill="#0F1F5C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="conductedEvents" name="Events Conducted" fill="#991B1B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A] mb-1">
              Selection Status Breakdown
            </h2>
            <p className="text-xs text-[#646D67] mb-5">
              Distribution across {totalSelection.toLocaleString('en-IN')} applications
            </p>
            <div className="space-y-4">
              {selectedVsRejected.map((entry) => {
                const count = Number(entry.value || 0);
                const pct = totalSelection > 0 ? Math.round((count / totalSelection) * 100) : 0;
                const barClass = SELECTION_TONES[entry.name] || 'bg-[#64748B]';
                return (
                  <div key={entry.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F172A]">{entry.name}</span>
                      <span className="font-mono tabular-nums text-[#475569]">
                        {count.toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F5F6F5] overflow-hidden">
                      <div className={`h-full rounded-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="pt-4 mt-4 border-t border-[#ECEEEB] text-xs text-[#646D67]">
            Updated from live registration records
          </div>
        </div>
      </div>

      {/* Supporting Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A] mb-4">Registrations by Unit</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={registrationsPerUnit}>
                <CartesianGrid vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    fontSize: '12px'
                  }}
                />
                <Bar dataKey="count" name="Registrations" fill="#0F1F5C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A] mb-4">Events by Month</h2>
          <div className="h-56">
            {eventsPerMonth.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No Events Scheduled Yet"
                description="Monthly NSS activity trends will appear once events are created."
                className="h-full py-4"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventsPerMonth}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="count" name="Events" fill="#64748B" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Top Volunteers by Attendance Percentage */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-base">
          Top Volunteers by Attendance %
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F5F6F5] border-b border-[#ECEEEB] text-xs font-semibold text-[#646D67]">
                <th className="py-2.5 px-4">#</th>
                <th className="py-2.5 px-4">Volunteer</th>
                <th className="py-2.5 px-4">Unit &amp; Department</th>
                <th className="py-2.5 px-4 text-center">Events Attended</th>
                <th className="py-2.5 px-4 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEEB]">
              {topAttendanceVolunteers.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={Award}
                      title="No Active Volunteers Yet"
                      description="Rankings appear once finalized event attendance records are available."
                      className="py-8"
                    />
                  </td>
                </tr>
              ) : (
                topAttendanceVolunteers.map((v, idx) => {
                  const tone = getAttendanceTone(v.attendancePercentage, v.hasAttendanceData);
                  return (
                    <tr key={v.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-xs">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-semibold">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#0F172A]">{v.name}</div>
                        <div className="font-mono text-xs text-[#64748B]">{v.reg_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#475569]">
                        <span className="font-mono font-medium text-[#0F1F5C]">{v.unit_number}</span>{' '}
                        &middot; {v.department}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono tabular-nums text-xs text-[#172033]">
                        {v.attendedEvents} / {v.totalEvents}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums border ${tone.bg} ${tone.text} ${tone.border}`}
                        >
                          {v.hasAttendanceData ? `${v.attendancePercentage}%` : 'No data'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
