export default function FormSkeleton({ sections = 2, showSidebar = false }) {
  return (
    <div
      className={showSidebar ? 'max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7' : 'space-y-5'}
      aria-busy="true"
      aria-label="Loading form"
    >
      {showSidebar && (
        <div className="rounded-[22px] bg-[#FDFDFC] border border-[#E3E7E4] p-6 sm:p-8 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 flex-1 max-w-2xl">
              <div className="nss-skeleton h-6 w-48 rounded-full" />
              <div className="nss-skeleton h-8 w-72 sm:w-96 rounded-lg" />
              <div className="nss-skeleton h-4 w-full max-w-lg rounded" />
            </div>
            <div className="w-full lg:w-[320px] rounded-2xl border border-[#E3E7E4] bg-[#F5F6F5] p-5 space-y-2.5">
              <div className="nss-skeleton h-4 w-36 rounded" />
              <div className="nss-skeleton h-3.5 w-full rounded" />
              <div className="nss-skeleton h-3.5 w-5/6 rounded" />
              <div className="nss-skeleton h-3.5 w-4/5 rounded" />
            </div>
          </div>
        </div>
      )}

      <div className={showSidebar ? 'grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-7 items-start' : ''}>
        {showSidebar && (
          <div className="hidden lg:block bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-5 space-y-3">
            <div className="nss-skeleton h-4 w-32 rounded" />
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className="nss-skeleton h-8 w-full rounded-lg" />
            ))}
          </div>
        )}

        <div className="space-y-5 min-w-0">
          {Array.from({ length: sections }).map((_, sIdx) => (
            <div
              key={sIdx}
              className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-7 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-5"
            >
              <div className="border-b border-[#E2E8F0] pb-3.5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="nss-skeleton h-5 w-8 rounded-md" />
                  <div className="nss-skeleton h-5 w-48 rounded-md" />
                </div>
                <div className="nss-skeleton h-3 w-72 max-w-full rounded" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((field) => (
                  <div key={field} className="nss-skeleton h-[50px] w-full rounded-xl" />
                ))}
              </div>

              {sIdx === 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="nss-skeleton h-[58px] rounded-xl" />
                  <div className="nss-skeleton h-[58px] rounded-xl" />
                </div>
              )}

              {sIdx > 0 && (
                <div className="nss-skeleton h-28 w-full rounded-xl border border-dashed border-[#E2E8F0]" />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
