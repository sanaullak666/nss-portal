export default function ChoiceGroup({
  id,
  name,
  value,
  onChange,
  options = [],
  variant = 'cards',
  layout = 'wrap',
  error = ''
}) {
  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const handleKeyDown = (e, currentIdx) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = (currentIdx + delta + normalized.length) % normalized.length;
    onChange?.({
      target: { name, value: normalized[nextIdx].value, type: 'radio' }
    });
  };

  if (variant === 'segmented') {
    return (
      <div>
        <div
          id={id}
          role="radiogroup"
          className={`flex items-center gap-1 p-1 rounded-xl bg-[#F8FAFC] border ${
            error ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15' : 'border-[#E2E8F0]'
          }`}
        >
          {normalized.map((opt, idx) => {
            const selected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                onClick={() =>
                  onChange?.({
                    target: { name, value: opt.value, type: 'radio' }
                  })
                }
                className={`flex-1 min-h-[40px] px-3 py-2 rounded-[9px] text-xs sm:text-sm transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]/60 focus-visible:ring-offset-1 ${
                  selected
                    ? 'bg-[#991B1B] text-white font-semibold shadow-sm'
                    : 'text-[#64748B] font-medium hover:text-[#172033] hover:bg-white/70'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {typeof error === 'string' && error && (
          <p className="mt-1.5 px-1 text-xs font-medium text-[#DC2626]">{error}</p>
        )}
      </div>
    );
  }

  const containerClass =
    layout === 'grid-2'
      ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
      : layout === 'grid-4'
      ? 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
      : 'flex flex-wrap gap-2.5';

  return (
    <div>
      <div
        id={id}
        role="radiogroup"
        className={`${containerClass} ${
          error ? 'p-1.5 rounded-xl ring-2 ring-[#DC2626]/20 bg-[#FEF2F2]/40' : ''
        }`}
      >
        {normalized.map((opt, idx) => {
          const selected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              onClick={() =>
                onChange?.({
                  target: { name, value: opt.value, type: 'radio' }
                })
              }
              className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]/60 focus-visible:ring-offset-2 ${
                layout === 'wrap' ? 'flex-1 min-w-[120px]' : ''
              } ${
                selected
                  ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B] ring-1 ring-[#991B1B]/15'
                  : 'bg-white border-[#E2E8F0] text-[#172033] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                  selected ? 'border-[#991B1B] bg-[#991B1B]' : 'border-[#CBD5E1] bg-white'
                }`}
              >
                {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
              </span>
              <span className="min-w-0">
                <span className={`block text-[14px] ${selected ? 'font-semibold text-[#991B1B]' : 'font-medium text-[#172033]'}`}>
                  {opt.label}
                </span>
                {opt.description && (
                  <span className="block text-[13px] font-medium text-[#64748B] mt-0.5 leading-snug">
                    {opt.description}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {typeof error === 'string' && error && (
        <p className="mt-1.5 px-1 text-xs font-medium text-[#DC2626]">{error}</p>
      )}
    </div>
  );
}
