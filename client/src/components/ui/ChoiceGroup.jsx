export default function ChoiceGroup({
  id,
  name,
  value,
  onChange,
  options = [],
  layout = 'wrap',
  error = false
}) {
  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const containerClass =
    layout === 'grid-2'
      ? 'grid grid-cols-2 gap-2.5'
      : 'flex flex-wrap gap-2';

  return (
    <div
      id={id}
      role="radiogroup"
      className={`${containerClass} ${error ? 'p-1.5 rounded-xl ring-2 ring-red-200 bg-red-50/40' : ''}`}
    >
      {normalized.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() =>
              onChange?.({
                target: { name, value: opt.value, type: 'radio' }
              })
            }
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors duration-150 cursor-pointer ${
              layout === 'wrap' ? 'flex-1 min-w-[104px]' : ''
            } ${
              selected
                ? 'bg-[#EEF2FF] border-[#0F1F5C] text-[#0F1F5C] font-semibold shadow-[0_1px_2px_rgba(15,31,92,0.08)]'
                : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] font-medium hover:bg-white hover:border-[#94A3B8]'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                selected ? 'border-[#0F1F5C] bg-[#0F1F5C]' : 'border-[#94A3B8] bg-white'
              }`}
            >
              {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
            </span>
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
