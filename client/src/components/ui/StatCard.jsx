const ICON_TONES = {
  navy: 'bg-[#EEF2FF] text-[#0F1F5C]',
  emerald: 'bg-emerald-50 text-emerald-700',
  crimson: 'bg-red-50 text-[#C81E2B]',
  amber: 'bg-amber-50 text-amber-700'
};

const VALUE_TONES = {
  navy: 'text-[#0F172A]',
  emerald: 'text-emerald-700',
  crimson: 'text-[#C81E2B]',
  amber: 'text-amber-700'
};

export default function StatCard({
  label,
  value,
  subtext = null,
  icon: Icon = null,
  tone = 'navy'
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#64748B]">{label}</div>
        <div className={`text-2xl sm:text-3xl font-bold tabular-nums mt-2 ${VALUE_TONES[tone] || VALUE_TONES.navy}`}>
          {value}
        </div>
        {subtext && <div className="text-xs text-[#64748B] mt-1 tabular-nums">{subtext}</div>}
      </div>
      {Icon && (
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${ICON_TONES[tone] || ICON_TONES.navy}`}>
          <Icon className="w-5 h-5" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
}
