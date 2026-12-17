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
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
      <div className="space-y-2 min-w-0">
        {(backLink || badges.length > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {backLink && (
              <Link
                to={backLink.to}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#172033] transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#64748B]" strokeWidth={1.75} />
                {backLink.label}
              </Link>
            )}
            {badges.map((badge, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  badge.tone === 'success'
                    ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                    : badge.tone === 'danger'
                    ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                    : badge.tone === 'warning'
                    ? 'bg-amber-50 text-[#D97706] border-amber-200'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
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

        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#172033] leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed max-w-3xl">
            {subtitle}
          </p>
        )}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
