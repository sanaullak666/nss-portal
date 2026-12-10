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
    <div className="rounded-2xl bg-[#091442] text-white p-5 sm:p-7 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 min-w-0">
          {(backLink || badges.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {backLink && (
                <Link
                  to={backLink.to}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 hover:bg-white/15 text-[11px] font-semibold text-white transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {backLink.label}
                </Link>
              )}
              {badges.map((badge, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] font-semibold uppercase tracking-wide border ${
                    badge.tone === 'success'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
                      : badge.tone === 'danger'
                      ? 'bg-[#C81E2B]/25 text-red-200 border-red-400/30'
                      : badge.tone === 'warning'
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                      : 'bg-white/10 text-slate-200 border-white/15'
                  }`}
                >
                  {badge.dot && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        badge.tone === 'success' ? 'bg-emerald-400 animate-pulse' : 'bg-white'
                      }`}
                    />
                  )}
                  {badge.label}
                </span>
              ))}
            </div>
          )}

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{subtitle}</p>}
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
