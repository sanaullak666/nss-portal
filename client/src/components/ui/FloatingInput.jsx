import { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';

export default function FloatingInput({
  id,
  name,
  label,
  type = 'text',
  value = '',
  onChange,
  placeholder = '',
  helperText = null,
  hint = null,
  error = '',
  success = '',
  required = false,
  disabled = false,
  readOnly = false,
  icon: Icon = null,
  className = '',
  inputClassName = '',
  ...rest
}) {
  const [focused, setFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;
  const hasValue = value !== undefined && value !== null && String(value).length > 0;
  const isFloating = focused || hasValue;
  const hasError = Boolean(error);
  const hasSuccess = !hasError && Boolean(success);

  const leftPad = Icon ? 'pl-10' : 'pl-3.5';
  const labelLeft = Icon ? 'left-10' : 'left-3.5';
  const rightPad = isPassword || hasError || hasSuccess ? 'pr-12' : 'pr-3.5';

  const containerStyle = disabled || readOnly
    ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
    : hasError
    ? 'bg-[#FEF2F2]/40 border-[#DC2626] ring-2 ring-[#DC2626]/15'
    : focused
    ? 'bg-white border-[#991B1B] ring-2 ring-[#991B1B]/15'
    : hasSuccess
    ? 'bg-white border-[#15803D]'
    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]';

  const labelTone = hasError
    ? 'text-[#DC2626]'
    : focused
    ? 'text-[#991B1B]'
    : hasSuccess
    ? 'text-[#15803D]'
    : 'text-[#64748B]';

  return (
    <div className={className}>
      <div className={`relative rounded-xl border transition-all duration-150 ${containerStyle}`}>
        {Icon && (
          <Icon
            className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
              hasError ? 'text-[#DC2626]' : focused ? 'text-[#991B1B]' : 'text-[#64748B]'
            }`}
            strokeWidth={1.6}
          />
        )}

        <label
          htmlFor={id}
          className={`pointer-events-none absolute ${labelLeft} truncate transition-all duration-150 select-none ${
            hint && !isPassword
              ? 'right-3.5 sm:right-28'
              : isPassword || hasError || hasSuccess
              ? 'right-12'
              : 'right-3.5'
          } ${
            isFloating
              ? `top-1.5 text-[12px] font-medium leading-tight ${labelTone}`
              : 'top-1/2 -translate-y-1/2 text-[14px] font-semibold text-[#64748B]'
          }`}
        >
          {label}
          {required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </label>

        {hint && !isPassword && (
          <span className="hidden sm:inline pointer-events-none absolute right-3.5 top-1.5 max-w-[100px] truncate text-[12px] font-medium text-[#64748B]">
            {hint}
          </span>
        )}

        <input
          id={id}
          name={name}
          type={resolvedType}
          value={value ?? ''}
          onChange={onChange}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholder={isFloating ? placeholder : ''}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          className={`w-full min-h-[54px] bg-transparent ${leftPad} ${rightPad} pt-5 pb-1.5 text-[16px] sm:text-[15px] font-normal text-[#172033] placeholder-[#94A3B8] focus:outline-none rounded-xl ${
            disabled || readOnly ? 'cursor-not-allowed text-[#475569]' : ''
          } ${inputClassName}`}
          {...rest}
        />

        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer transition-colors"
          >
            {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.6} /> : <Eye className="w-4 h-4" strokeWidth={1.6} />}
          </button>
        ) : hasError ? (
          <AlertCircle className="w-4 h-4 text-[#DC2626] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
        ) : hasSuccess ? (
          <CheckCircle2 className="w-4 h-4 text-[#15803D] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
        ) : null}
      </div>

      {(typeof error === 'string' && error) || (typeof success === 'string' && success) || helperText ? (
        <p
          className={`mt-1.5 px-1 text-[13px] font-medium ${
            typeof error === 'string' && error
              ? 'text-[#DC2626]'
              : typeof success === 'string' && success
              ? 'text-[#15803D]'
              : 'text-[#64748B]'
          }`}
        >
          {(typeof error === 'string' && error) ||
            (typeof success === 'string' && success) ||
            helperText}
        </p>
      ) : null}
    </div>
  );
}
