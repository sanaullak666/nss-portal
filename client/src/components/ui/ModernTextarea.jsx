import { useState } from 'react';

export default function ModernTextarea({
  id,
  name,
  label,
  value = '',
  onChange,
  placeholder = '',
  helperText = null,
  hint = null,
  error = '',
  rows = 3,
  required = false,
  disabled = false,
  readOnly = false,
  className = ''
}) {
  const [focused, setFocused] = useState(false);
  const hasValue = value !== undefined && value !== null && String(value).length > 0;
  const isFloating = focused || hasValue;
  const hasError = Boolean(error);

  const containerStyle =
    disabled || readOnly
      ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
      : hasError
      ? 'bg-[#FEF2F2]/40 border-[#DC2626] ring-2 ring-[#DC2626]/15'
      : focused
      ? 'bg-white border-[#991B1B] ring-2 ring-[#991B1B]/15'
      : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]';

  return (
    <div className={className}>
      <div className={`relative rounded-xl border transition-all duration-150 ${containerStyle}`}>
        <label
          htmlFor={id}
          className={`pointer-events-none absolute left-3.5 truncate transition-all duration-150 select-none ${
            hint ? 'right-3.5 sm:right-32' : 'right-3.5'
          } ${
            isFloating
              ? `top-2 text-[12px] font-medium leading-tight ${
                  hasError ? 'text-[#DC2626]' : focused ? 'text-[#991B1B]' : 'text-[#64748B]'
                }`
              : 'top-3.5 text-[14px] font-semibold text-[#64748B]'
          }`}
        >
          {label}
          {required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </label>

        {hint && (
          <span className="hidden sm:inline pointer-events-none absolute right-3.5 top-2 max-w-[116px] truncate text-[12px] font-medium text-[#64748B]">
            {hint}
          </span>
        )}

        <textarea
          id={id}
          name={name}
          rows={rows}
          value={value ?? ''}
          onChange={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={isFloating ? placeholder : ''}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          className={`w-full bg-transparent px-3.5 pt-6 pb-2.5 text-[16px] sm:text-[15px] font-normal text-[#172033] placeholder-[#94A3B8] focus:outline-none rounded-xl resize-y ${
            disabled || readOnly ? 'cursor-not-allowed text-[#475569]' : ''
          }`}
        />
      </div>

      {((typeof error === 'string' && error) || helperText) && (
        <p className={`mt-1.5 px-1 text-[13px] font-medium ${typeof error === 'string' && error ? 'text-[#DC2626]' : 'text-[#64748B]'}`}>
          {(typeof error === 'string' && error) || helperText}
        </p>
      )}
    </div>
  );
}
