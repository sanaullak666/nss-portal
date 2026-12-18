const ICON_TONES = {
  navy: 'bg-[#F8FAFC] text-[#172033] border border-[#E2E8F0]',
  emerald: 'bg-emerald-50 text-[#15803D] border border-emerald-200/70',
  crimson: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]/70',
  amber: 'bg-amber-50 text-[#D97706] border border-amber-200/70',
  crimsonGradient: 'bg-white/15 text-white border border-white/20'
};

const VALUE_TONES = {
  navy: 'text-[#172033]',
  emerald: 'text-[#15803D]',
  crimson: 'text-[#991B1B]',
  amber: 'text-[#D97706]',
  crimsonGradient: 'text-white'
};

export default function StatCard({
  label,
  value,
  subtext = null,
  icon: Icon = null,
  tone = 'navy',
  accent = null
}) {
  const isCrimsonHero = accent === 'crimson' || tone === 'crimsonGradient';

  return (
    <div
      className={`rounded-2xl p-5 flex items-start justify-between gap-4 transition-all ${
        isCrimsonHero
          ? 'bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white shadow-[0_12px_28px_-6px_rgba(153,27,27,0.38)]'
          : 'bg-white border border-[#E2E8F0] shadow-[0_2px_12px_rgba(15,23,42,0.04)]'
      }`}
    >
      <div className="min-w-0">
        <div className={`text-xs font-semibold ${isCrimsonHero ? 'text-red-100' : 'text-[#64748B]'}`}>
          {label}
        </div>
        <div
          className={`text-2xl sm:text-3xl font-bold tabular-nums mt-2 ${
            isCrimsonHero ? 'text-white' : VALUE_TONES[tone] || VALUE_TONES.navy
          }`}
        >
          {value}
        </div>
        {subtext && (
          <div className="mt-2">
            <span
              className={`inline-block max-w-full px-2.5 py-1 rounded-xl text-[11px] font-medium leading-snug tabular-nums ${
                isCrimsonHero
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {subtext}
            </span>
          </div>
        )}
      </div>
      {Icon && (
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isCrimsonHero ? ICON_TONES.crimsonGradient : ICON_TONES[tone] || ICON_TONES.navy
          }`}
        >
          <Icon className="w-4 h-4" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
}
