export default function TableSkeleton({
  rows = 5,
  columns = 5,
  mobileOnly = false,
  desktopOnly = false,
  showPagination = false
}) {
  return (
    <div aria-busy="true" aria-label="Loading records">
      {/* Mobile Card Skeleton */}
      {!desktopOnly && (
        <div className={`${mobileOnly ? '' : 'md:hidden'} divide-y divide-[#E2E8F0]`}>
          {Array.from({ length: Math.min(rows, 4) }).map((_, rIdx) => (
            <div key={rIdx} className="p-4 space-y-3 bg-white">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="nss-skeleton h-4 w-40 rounded" />
                  <div className="nss-skeleton h-3 w-28 rounded" />
                </div>
                <div className="nss-skeleton h-5 w-16 rounded-full shrink-0" />
              </div>
              <div className="nss-skeleton h-3 w-48 rounded" />
              <div className="flex gap-2 pt-1">
                <div className="nss-skeleton h-8 flex-1 rounded-lg" />
                <div className="nss-skeleton h-8 w-20 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Desktop Rows Skeleton */}
      {!mobileOnly && (
        <div className={`${desktopOnly ? '' : 'hidden md:block'} divide-y divide-[#E2E8F0]`}>
          {Array.from({ length: rows }).map((_, rIdx) => (
            <div key={rIdx} className="px-4 py-3.5 flex items-center gap-4 bg-white">
              {Array.from({ length: columns }).map((__, cIdx) => {
                const widthClass =
                  cIdx === 0
                    ? 'w-24'
                    : cIdx === 1
                    ? 'flex-1 max-w-[200px]'
                    : cIdx === columns - 1
                    ? 'w-24 ml-auto'
                    : 'w-28 flex-1 max-w-[140px]';
                return <div key={cIdx} className={`nss-skeleton h-4 rounded ${widthClass}`} />;
              })}
            </div>
          ))}
        </div>
      )}

      {showPagination && (
        <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
          <div className="nss-skeleton h-3.5 w-36 rounded" />
          <div className="flex gap-2">
            <div className="nss-skeleton h-8 w-16 rounded-lg" />
            <div className="nss-skeleton h-8 w-16 rounded-lg" />
          </div>
        </div>
      )}
    </div>
  );
}
