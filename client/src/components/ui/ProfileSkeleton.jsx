export default function ProfileSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading profile">
      {/* Hero Banner Skeleton */}
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3">
        <div className="flex gap-2">
          <div className="nss-skeleton h-6 w-20 rounded-full" />
          <div className="nss-skeleton h-6 w-28 rounded-full" />
        </div>
        <div className="nss-skeleton h-7 w-56 rounded-lg" />
        <div className="nss-skeleton h-4 w-80 max-w-full rounded" />
      </div>

      {/* Institutional Details Skeleton */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-4">
        <div className="nss-skeleton h-5 w-44 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="nss-skeleton h-5 w-full rounded" />
          ))}
        </div>
      </div>

      {/* Form Card Skeleton */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-4">
        <div className="nss-skeleton h-5 w-52 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="nss-skeleton h-[50px] rounded-xl" />
          <div className="nss-skeleton h-[50px] rounded-xl" />
        </div>
        <div className="nss-skeleton h-20 w-full rounded-xl" />
        <div className="nss-skeleton h-20 w-full rounded-xl" />
        <div className="nss-skeleton h-11 w-36 rounded-xl" />
      </div>
    </div>
  );
}
