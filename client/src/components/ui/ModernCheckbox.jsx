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
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/20 ${
            checked
              ? 'bg-[#0F1F5C] border-[#0F1F5C]'
              : 'bg-[#CBD5E1] border-[#CBD5E1] hover:bg-[#94A3B8]'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
              checked ? 'translate-x-4.5' : 'translate-x-0.5'
            }`}
          />
        </button>
        {label && (
          <span
            onClick={triggerChange}
            className="text-xs sm:text-sm font-medium text-[#334155] cursor-pointer select-none"
          >
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <button
        id={id}
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={typeof label === 'string' ? label : ariaLabel}
        onClick={triggerChange}
        className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/20 ${
          checked
            ? 'bg-[#0F1F5C] border-[#0F1F5C] text-white'
            : 'bg-white border-[#CBD5E1] hover:border-[#0F1F5C]'
        }`}
      >
        {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
      </button>
      {label && (
        <span
          onClick={triggerChange}
          className="text-xs sm:text-sm font-medium text-[#334155] cursor-pointer select-none"
        >
          {label}
        </span>
      )}
    </div>
  );
}
