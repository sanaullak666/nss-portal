export default function DashboardSkeleton({ variant = 'admin' }) {
  const kpiCount = variant === 'volunteer' ? 3 : 4;
  const kpiGridCols =
    variant === 'volunteer' ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4';

  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      {/* Hero Banner Skeleton */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-3 flex-1">
            <div className="flex gap-2">
              <div className="nss-skeleton h-6 w-28 rounded-full" />
              <div className="nss-skeleton h-6 w-24 rounded-full" />
            </div>
            <div className="nss-skeleton h-8 w-64 sm:w-80 rounded-lg" />
            <div className="nss-skeleton h-4 w-full max-w-md rounded-md" />
          </div>
          <div className="flex gap-2.5 shrink-0">
            <div className="nss-skeleton h-10 w-36 rounded-xl" />
            <div className="nss-skeleton h-10 w-32 rounded-xl" />
          </div>
        </div>
      </div>

      {/* KPI Cards Skeleton */}
      <div className={`grid ${kpiGridCols} gap-4`}>
        {Array.from({ length: kpiCount }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="nss-skeleton h-3.5 w-24 rounded" />
              <div className="nss-skeleton h-8 w-8 rounded-lg" />
            </div>
            <div className="nss-skeleton h-8 w-20 rounded-md" />
            <div className="nss-skeleton h-3 w-28 rounded" />
          </div>
        ))}
      </div>

      {/* Charts / Feed Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="nss-skeleton h-5 w-48 rounded" />
            <div className="nss-skeleton h-3.5 w-28 rounded" />
          </div>
          <div className="h-64 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex items-end gap-3">
            {[45, 72, 60, 88, 52, 76, 64, 80].map((pct, barIdx) => (
              <div key={barIdx} className="flex-1 flex items-end h-full">
                <div
                  className="nss-skeleton w-full rounded-t-md"
                  style={{ height: `${pct}%` }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-4">
          <div className="nss-skeleton h-5 w-40 rounded" />
          <div className="space-y-3.5 pt-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="space-y-2">
                <div className="flex justify-between">
                  <div className="nss-skeleton h-3.5 w-24 rounded" />
                  <div className="nss-skeleton h-3.5 w-14 rounded" />
                </div>
                <div className="nss-skeleton h-2.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
