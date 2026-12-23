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
      className={`relative overflow-hidden rounded-[22px] p-5 flex items-start justify-between gap-4 transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
        isCrimsonHero
          ? 'bg-gradient-to-br from-[#991B1B] via-[#7F1D1D] to-[#450A0A] text-white shadow-[0_14px_30px_-14px_rgba(153,27,27,0.55)]'
          : 'bg-[#FDFDFC] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]'
      }`}
    >
      {isCrimsonHero && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_80%_at_100%_100%,rgba(248,113,113,0.22),transparent_60%)]"
        />
      )}
      <div className="relative min-w-0">
        <div className={`text-[13px] font-medium tracking-[-0.01em] ${isCrimsonHero ? 'text-red-100' : 'text-[#646D67]'}`}>
          {label}
        </div>
        <div
          className={`text-[28px] sm:text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums mt-3 ${
            isCrimsonHero ? 'text-white' : VALUE_TONES[tone] || VALUE_TONES.navy
          }`}
        >
          {value}
        </div>
        {subtext && (
          <div className="mt-2.5">
            <span
              className={`inline-block max-w-full px-2.5 py-1 rounded-full text-[13px] font-medium leading-snug tabular-nums ${
                isCrimsonHero
                  ? 'bg-white/15 text-white'
                  : 'bg-[#F5F6F5] text-[#475569] border border-[#E3E7E4]/70'
              }`}
            >
              {subtext}
            </span>
          </div>
        )}
      </div>
      {Icon && (
        <div
          className={`relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ${
            isCrimsonHero ? ICON_TONES.crimsonGradient : ICON_TONES[tone] || ICON_TONES.navy
          }`}
        >
          <Icon className="w-4 h-4" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
}
