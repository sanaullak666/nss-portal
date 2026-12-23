import { Link } from 'react-router-dom';

export function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function BentoGreetingHeader({
  name,
  subtitle,
  badges = [],
  actions = null
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
      <div className="space-y-1.5 min-w-0">
        {badges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {badges.map((b, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  b.tone === 'success'
                    ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                    : b.tone === 'danger'
                    ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                    : 'bg-white text-[#475569] border-[#E2E8F0]'
                }`}
              >
                {b.dot && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      b.tone === 'success' ? 'bg-[#15803D]' : 'bg-[#991B1B]'
                    }`}
                  />
                )}
                {b.label}
              </span>
            ))}
          </div>
        )}
        <h1 className="text-2xl sm:text-[30px] font-semibold tracking-[-0.03em] text-[#172033] leading-tight truncate">
          {getTimeGreeting()}, {name}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-[#64748B]">{subtitle}</p>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function BentoHeroMetricCard({
  eyebrow,
  value,
  subtext,
  statusPill = null,
  rightSlot = null,
  primaryAction = null,
  secondaryAction = null,
  footer = null
}) {
  return (
    <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 sm:p-6 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 flex flex-col justify-between gap-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#646D67] tracking-[-0.01em]">{eyebrow}</span>
          {statusPill}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-3xl sm:text-[38px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[#172033]">
              {value}
            </div>
            {subtext && <div className="text-xs text-[#646D67] mt-1.5 tabular-nums">{subtext}</div>}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      </div>

      <div className="space-y-3">
        {(primaryAction || secondaryAction) && (
          <div className="flex flex-wrap items-center gap-2">
            {primaryAction && (
              <Link
                to={primaryAction.to}
                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold transition-colors"
              >
                {primaryAction.icon && <primaryAction.icon className="w-3.5 h-3.5" strokeWidth={1.75} />}
                {primaryAction.label}
              </Link>
            )}
            {secondaryAction && (
              <Link
                to={secondaryAction.to}
                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#172033] text-xs font-semibold transition-colors"
              >
                {secondaryAction.icon && <secondaryAction.icon className="w-3.5 h-3.5" strokeWidth={1.75} />}
                {secondaryAction.label}
              </Link>
            )}
          </div>
        )}
        {footer && <div className="pt-3 border-t border-[#F1F5F9]">{footer}</div>}
      </div>
    </div>
  );
}

export function BentoMiniStatCard({
  label,
  value,
  badgeText = null,
  icon: Icon = null,
  accent = 'default'
}) {
  const isCrimson = accent === 'crimson';

  return (
    <div
      className={`relative overflow-hidden rounded-[22px] p-4 sm:p-5 flex flex-col justify-between gap-3 transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
        isCrimson
          ? 'bg-gradient-to-br from-[#991B1B] via-[#7F1D1D] to-[#450A0A] text-white shadow-[0_14px_30px_-14px_rgba(153,27,27,0.55)]'
          : 'bg-[#FDFDFC] border border-[#E3E7E4] text-[#172033] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]'
      }`}
    >
      {isCrimson && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_100%_100%,rgba(248,113,113,0.22),transparent_60%)]"
        />
      )}
      <div className="relative flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold tracking-[-0.01em] ${
            isCrimson ? 'text-red-100' : 'text-[#646D67]'
          }`}
        >
          {label}
        </span>
        {Icon && (
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              isCrimson
                ? 'bg-white/15 text-white border border-white/20'
                : 'bg-[#F5F6F5] text-[#172033] border border-[#E3E7E4]'
            }`}
          >
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </span>
        )}
      </div>

      <div className="relative">
        <div className="text-2xl sm:text-[28px] font-semibold tracking-[-0.035em] tabular-nums leading-tight">
          {value}
        </div>
        {badgeText && (
          <div className="mt-1.5">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                isCrimson
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F5F6F5] text-[#475569] border border-[#E3E7E4]/70'
              }`}
            >
              {badgeText}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
