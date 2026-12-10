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

const SELECTION_TONES = {
  Selected: 'bg-emerald-600',
  Active: 'bg-[#0F1F5C]',
  Rejected: 'bg-red-600'
};

export default function AnalyticsCharts({ data }) {
  const {
    registrationsPerUnit = [],
    selectedVsRejected = [],
    hoursPerUnit = [],
    eventsPerMonth = [],
    topVolunteers = []
  } = data || {};

  const totalSelection = selectedVsRejected.reduce((sum, item) => sum + Number(item.value || 0), 0);

  return (
    <div className="space-y-6">
      {/* Primary Lead Chart + Selection Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Service Hours &amp; Volunteers by Unit
            </h2>
            <span className="text-xs text-[#64748B]">Cumulative verified totals</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hoursPerUnit}>
                <CartesianGrid vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="hours" name="Service Hours" fill="#0F1F5C" radius={[6, 6, 0, 0]} />
                <Bar dataKey="volunteers" name="Volunteers" fill="#94A3B8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] mb-1">
              Selection Status Breakdown
            </h2>
            <p className="text-xs text-[#64748B] mb-5">
              Distribution across {totalSelection.toLocaleString('en-IN')} applications
            </p>
            <div className="space-y-4">
              {selectedVsRejected.map((entry) => {
                const count = Number(entry.value || 0);
                const pct = totalSelection > 0 ? Math.round((count / totalSelection) * 100) : 0;
                const barClass = SELECTION_TONES[entry.name] || 'bg-[#6B7487]';
                return (
                  <div key={entry.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#111827]">{entry.name}</span>
                      <span className="font-mono tabular-nums text-[#4B5565]">
                        {count.toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-sm bg-[#ECEFF4] overflow-hidden">
                      <div className={`h-full ${barClass}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="pt-4 mt-4 border-t border-[#111827]/10 text-xs text-[#6B7487]">
            Updated from live registration records
          </div>
        </div>
      </div>

      {/* Supporting Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-4">Registrations by Unit</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={registrationsPerUnit}>
                <CartesianGrid vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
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

        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-4">Events by Month</h2>
          <div className="h-56">
            {eventsPerMonth.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#6B7487]">
                No events scheduled yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventsPerMonth}>
                  <CartesianGrid vertical={false} stroke="#E5E7EB" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7487' }} axisLine={false} tickLine={false} />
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

      {/* Top Volunteers */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base">
          Top Volunteers by Service Hours
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                <th className="py-2.5 px-4">#</th>
                <th className="py-2.5 px-4">Volunteer</th>
                <th className="py-2.5 px-4">Unit &amp; Department</th>
                <th className="py-2.5 px-4 text-right">Total Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/8">
              {topVolunteers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#6B7487] text-xs">
                    No active volunteers yet
                  </td>
                </tr>
              ) : (
                topVolunteers.map((v, idx) => (
                  <tr key={v.id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-semibold">
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-[#111827]">{v.name}</div>
                      <div className="font-mono text-xs text-[#6B7487]">{v.reg_code}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#4B5565]">
                      <span className="font-mono font-medium text-[#0F1F5C]">{v.unit_number}</span>{' '}
                      &middot; {v.department}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-700">
                      {v.total_hours} hrs
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
