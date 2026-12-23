import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function PageHero({
  badges = [],
  title,
  subtitle = null,
  backLink = null,
  actions = null
}) {
  return (
    <div className="rounded-[22px] bg-[#FDFDFC] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
      <div className="space-y-2 min-w-0">
        {(backLink || badges.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {backLink && (
              <Link
                to={backLink.to}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] rounded-full bg-[#F5F6F5] hover:bg-[#EAECEB] border border-[#E3E7E4] text-[14px] font-semibold text-[#172033] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#646D67]" strokeWidth={1.75} />
                {backLink.label}
              </Link>
            )}
            {badges.map((badge, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[13px] font-medium border ${
                  badge.tone === 'success'
                    ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                    : badge.tone === 'danger'
                    ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                    : badge.tone === 'warning'
                    ? 'bg-amber-50 text-[#D97706] border-amber-200'
                    : 'bg-[#F5F6F5] text-[#475569] border-[#E3E7E4]'
                }`}
              >
                {badge.dot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      badge.tone === 'success'
                        ? 'bg-[#15803D] animate-pulse'
                        : badge.tone === 'danger'
                        ? 'bg-[#DC2626]'
                        : 'bg-[#172033]'
                    }`}
                  />
                )}
                {badge.label}
              </span>
            ))}
          </div>
        )}

        <h1 className="text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] text-[#172033] leading-[1.15]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[15px] font-normal text-[#646D67] leading-relaxed max-w-3xl">
            {subtitle}
          </p>
        )}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}
