import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';

const PIE_COLORS = ['#0284C7', '#16A34A', '#DC2626'];

export default function AnalyticsCharts({ data }) {
  const {
    registrationsPerUnit = [],
    selectedVsRejected = [],
    hoursPerUnit = [],
    eventsPerMonth = [],
    topVolunteers = []
  } = data || {};

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Registrations per Unit */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-sm font-extrabold text-[#0F1F5C] mb-4">Registrations per Unit</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={registrationsPerUnit}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Registrations" fill="#0F1F5C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Selected vs Rejected */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-sm font-extrabold text-[#0F1F5C] mb-4">
            Selection Status Breakdown
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={selectedVsRejected}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {selectedVsRejected.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Hours per Unit */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-sm font-extrabold text-[#0F1F5C] mb-4">
            Volunteers &amp; Service Hours per Unit
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hoursPerUnit}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="unit_number" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="hours" name="Total Hours" fill="#16A34A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="volunteers" name="Volunteers" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Events per Month */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-sm font-extrabold text-[#0F1F5C] mb-4">Events per Month</h2>
          <div className="h-64">
            {eventsPerMonth.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No events scheduled yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={eventsPerMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Events" fill="#B91C1C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Top Volunteers */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C] text-sm">
          Top Volunteers by Service Hours
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <th className="py-2.5 px-4">#</th>
                <th className="py-2.5 px-4">Volunteer</th>
                <th className="py-2.5 px-4">Unit &amp; Dept</th>
                <th className="py-2.5 px-4 text-right">Total Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topVolunteers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500 text-xs">
                    No active volunteers yet.
                  </td>
                </tr>
              ) : (
                topVolunteers.map((v, idx) => (
                  <tr key={v.id}>
                    <td className="py-2.5 px-4 font-bold text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-slate-900">{v.name}</div>
                      <div className="text-xs text-slate-500">{v.reg_code}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <span className="font-bold text-[#0F1F5C]">{v.unit_number}</span> &bull;{' '}
                      {v.department}
                    </td>
                    <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700">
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
