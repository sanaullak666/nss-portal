export default function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      {/* Greeting Header Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
        <div className="space-y-2.5 flex-1">
          <div className="flex gap-2">
            <div className="nss-skeleton h-5 w-24 rounded-full" />
            <div className="nss-skeleton h-5 w-32 rounded-full" />
          </div>
          <div className="nss-skeleton h-8 w-64 sm:w-80 rounded-lg" />
          <div className="nss-skeleton h-4 w-full max-w-md rounded-md" />
        </div>
        <div className="flex gap-2 shrink-0">
          <div className="nss-skeleton h-9 w-36 rounded-full" />
          <div className="nss-skeleton h-9 w-32 rounded-full" />
        </div>
      </div>

      {/* Top 12-Col Bento Mosaic Skeleton */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Hero Card */}
        <div className="xl:col-span-4 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-5">
          <div className="flex justify-between">
            <div className="nss-skeleton h-3.5 w-28 rounded" />
            <div className="nss-skeleton h-5 w-20 rounded-full" />
          </div>
          <div className="space-y-2">
            <div className="nss-skeleton h-10 w-32 rounded-lg" />
            <div className="nss-skeleton h-3.5 w-44 rounded" />
          </div>
          <div className="flex gap-2">
            <div className="nss-skeleton h-10 flex-1 rounded-full" />
            <div className="nss-skeleton h-10 flex-1 rounded-full" />
          </div>
        </div>

        {/* Center 2x2 Mini Cards */}
        <div className="xl:col-span-4 grid grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="nss-skeleton h-3.5 w-20 rounded" />
                <div className="nss-skeleton h-9 w-9 rounded-full" />
              </div>
              <div className="nss-skeleton h-7 w-16 rounded-md" />
              <div className="nss-skeleton h-4 w-24 rounded-full" />
            </div>
          ))}
        </div>

        {/* Right Tall Chart Card */}
        <div className="xl:col-span-4 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="nss-skeleton h-4 w-32 rounded" />
            <div className="nss-skeleton h-7 w-32 rounded-full" />
          </div>
          <div className="h-52 rounded-2xl bg-[#F5F6F5] border border-[#E3E7E4] p-4 flex items-end gap-3">
            {[45, 72, 60, 88, 52, 76].map((pct, barIdx) => (
              <div key={barIdx} className="flex-1 flex items-end h-full">
                <div className="nss-skeleton w-full rounded-t-md" style={{ height: `${pct}%` }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Bento Row Skeleton */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 space-y-4">
          <div className="nss-skeleton h-4 w-40 rounded" />
          {[1, 2, 3].map((r) => (
            <div key={r} className="space-y-1.5">
              <div className="nss-skeleton h-3 w-full rounded" />
              <div className="nss-skeleton h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
        <div className="xl:col-span-7 bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 space-y-3">
          <div className="flex justify-between">
            <div className="nss-skeleton h-4 w-44 rounded" />
            <div className="nss-skeleton h-8 w-44 rounded-full" />
          </div>
          {[1, 2, 3, 4].map((r) => (
            <div key={r} className="nss-skeleton h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
