import { Check } from 'lucide-react';

export default function ModernCheckbox({
  id,
  name,
  checked = false,
  onChange,
  label = null,
  variant = 'box',
  ariaLabel = 'Toggle selection',
  className = ''
}) {
  const triggerChange = () => {
    onChange?.({
      target: { name, checked: !checked, type: 'checkbox' }
    });
  };

  if (variant === 'switch') {
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={typeof label === 'string' ? label : ariaLabel}
          onClick={triggerChange}
          className="min-w-[44px] min-h-[44px] -m-2.5 p-2.5 inline-flex items-center justify-center shrink-0 cursor-pointer focus:outline-none group"
        >
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 group-focus-visible:ring-2 group-focus-visible:ring-[#991B1B]/25 ${
              checked
                ? 'bg-[#991B1B] border-[#991B1B]'
                : 'bg-[#E2E8F0] border-[#CBD5E1] group-hover:bg-[#CBD5E1]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                checked ? 'translate-x-4.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
        {label && (
          <span
            onClick={triggerChange}
            className="text-xs sm:text-sm font-medium text-[#172033] cursor-pointer select-none"
          >
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <button
        id={id}
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={typeof label === 'string' ? label : ariaLabel}
        onClick={triggerChange}
        className="min-w-[44px] min-h-[44px] -m-2.5 p-2.5 inline-flex items-center justify-center shrink-0 cursor-pointer focus:outline-none group"
      >
        <span
          className={`w-[18px] h-[18px] rounded-[6px] border flex items-center justify-center transition-colors duration-150 group-focus-visible:ring-2 group-focus-visible:ring-[#991B1B]/25 ${
            checked
              ? 'bg-[#991B1B] border-[#991B1B] text-white'
              : 'bg-white border-[#CBD5E1] group-hover:border-[#991B1B]'
          }`}
        >
          {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
        </span>
      </button>
      {label && (
        <span
          onClick={triggerChange}
          className="text-xs sm:text-sm font-medium text-[#172033] cursor-pointer select-none"
        >
          {label}
        </span>
      )}
    </div>
  );
}
