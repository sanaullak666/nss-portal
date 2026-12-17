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
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#172033] leading-tight truncate">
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
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-5">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#64748B]">{eyebrow}</span>
          {statusPill}
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums text-[#172033]">
              {value}
            </div>
            {subtext && <div className="text-xs text-[#64748B] mt-1 tabular-nums">{subtext}</div>}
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
      className={`rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-transform duration-150 ${
        isCrimson
          ? 'bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white shadow-[0_12px_28px_-6px_rgba(153,27,27,0.42)]'
          : 'bg-white border border-[#E2E8F0] text-[#172033] shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            isCrimson ? 'text-red-100' : 'text-[#64748B]'
          }`}
        >
          {label}
        </span>
        {Icon && (
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isCrimson
                ? 'bg-white/15 text-white border border-white/20'
                : 'bg-[#F8FAFC] text-[#172033] border border-[#E2E8F0]'
            }`}
          >
            <Icon className="w-4 h-4" strokeWidth={1.75} />
          </span>
        )}
      </div>

      <div>
        <div className="text-2xl sm:text-[26px] font-bold tabular-nums leading-tight">
          {value}
        </div>
        {badgeText && (
          <div className="mt-1.5">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                isCrimson
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F1F5F9] text-[#475569]'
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
