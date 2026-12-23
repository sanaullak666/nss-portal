import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';

export default function AnimatedOtpInput({
  value = '',
  onChange,
  length = 6,
  disabled = false,
  error = '',
  autoFocus = true,
  label = 'Verification OTP',
  helperText = 'Enter or paste the 6-digit code'
}) {
  const inputsRef = useRef([]);
  const [focusedIdx, setFocusedIdx] = useState(autoFocus ? 0 : -1);
  const [poppedIdx, setPoppedIdx] = useState(-1);
  const [shakeKey, setShakeKey] = useState(0);

  const digits = Array.from({ length }, (_, idx) => value[idx] || '');
  const filledCount = digits.filter(Boolean).length;
  const isComplete = filledCount === length;

  useEffect(() => {
    if (autoFocus && !disabled) {
      const targetIdx = Math.min(filledCount, length - 1);
      inputsRef.current[targetIdx]?.focus();
    }
  }, [autoFocus, disabled, length]);

  useEffect(() => {
    if (error) {
      setShakeKey((k) => k + 1);
    }
  }, [error]);

  const emit = (nextDigits) => {
    onChange(nextDigits.join('').slice(0, length));
  };

  const triggerPop = (idx) => {
    setPoppedIdx(idx);
    window.setTimeout(() => {
      setPoppedIdx((cur) => (cur === idx ? -1 : cur));
    }, 220);
  };

  const handleChange = (idx, raw) => {
    if (disabled) return;
    const cleaned = String(raw || '').replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[idx] = '';
      emit(next);
      return;
    }

    // Handle multi-digit paste or OS autofill into a single input
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && idx + i < length; i++) {
        next[idx + i] = cleaned[i];
        triggerPop(idx + i);
      }
      emit(next);
      const nextFocus = Math.min(idx + cleaned.length, length - 1);
      inputsRef.current[nextFocus]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = cleaned[0];
    emit(next);
    triggerPop(idx);
    if (idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx, e) => {
    if (disabled) return;
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...digits];
      if (next[idx]) {
        next[idx] = '';
        emit(next);
      } else if (idx > 0) {
        next[idx - 1] = '';
        emit(next);
        inputsRef.current[idx - 1]?.focus();
      }
      return;
    }
    if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      inputsRef.current[idx - 1]?.focus();
      return;
    }
    if (e.key === 'ArrowRight' && idx < length - 1) {
      e.preventDefault();
      inputsRef.current[idx + 1]?.focus();
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      inputsRef.current[0]?.focus();
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      inputsRef.current[length - 1]?.focus();
    }
  };

  const handlePaste = (idx, e) => {
    if (disabled) return;
    const pasted = e.clipboardData?.getData('text') || '';
    const cleaned = pasted.replace(/\D/g, '').slice(0, length);
    if (!cleaned) return;
    e.preventDefault();
    const startIdx = cleaned.length === length ? 0 : idx;
    const next = [...digits];
    for (let i = 0; i < cleaned.length && startIdx + i < length; i++) {
      next[startIdx + i] = cleaned[i];
      triggerPop(startIdx + i);
    }
    emit(next);
    const nextFocus = Math.min(startIdx + cleaned.length, length - 1);
    inputsRef.current[nextFocus]?.focus();
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-semibold text-[#172033] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#991B1B]" strokeWidth={1.8} />
          {label}
        </span>
        <span
          className={`text-[13px] font-medium transition-colors ${
            error
              ? 'text-[#DC2626]'
              : isComplete
              ? 'text-[#15803D] inline-flex items-center gap-1'
              : 'text-[#64748B]'
          }`}
        >
          {isComplete && !error ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
              Code ready
            </>
          ) : (
            `${filledCount} / ${length} digits`
          )}
        </span>
      </div>

      <div
        key={shakeKey}
        className={`grid grid-cols-6 gap-1.5 sm:gap-2.5 ${error ? 'nss-otp-shake' : ''}`}
        role="group"
        aria-label={label}
      >
        {digits.map((digit, idx) => {
          const isFocused = focusedIdx === idx;
          const isFilled = Boolean(digit);
          const isPopped = poppedIdx === idx;

          let boxClasses =
            'bg-[#F8FAFC] border-[#CBD5E1] text-[#172033] hover:border-[#94A3B8]';
          if (error) {
            boxClasses =
              'bg-red-50/70 border-[#DC2626] text-[#991B1B] ring-2 ring-[#DC2626]/15';
          } else if (isFocused) {
            boxClasses =
              'bg-white border-[#991B1B] text-[#172033] ring-4 ring-[#991B1B]/15 -translate-y-0.5 shadow-sm';
          } else if (isComplete) {
            boxClasses =
              'bg-emerald-50/60 border-[#15803D]/60 text-[#15803D] shadow-xs';
          } else if (isFilled) {
            boxClasses =
              'bg-white border-[#991B1B]/60 text-[#172033] shadow-xs';
          }

          return (
            <div key={idx} className="relative min-w-0">
              <input
                ref={(el) => {
                  inputsRef.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={length}
                disabled={disabled}
                value={digit}
                aria-label={`OTP digit ${idx + 1} of ${length}`}
                onFocus={(e) => {
                  setFocusedIdx(idx);
                  e.target.select();
                }}
                onBlur={() => setFocusedIdx((cur) => (cur === idx ? -1 : cur))}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={(e) => handlePaste(idx, e)}
                className={`w-full h-12 sm:h-14 rounded-xl border-2 text-center font-mono text-[18px] sm:text-[20px] font-semibold tabular-nums focus:outline-none transition-all duration-150 disabled:opacity-50 ${boxClasses} ${
                  isPopped ? 'nss-otp-pop' : ''
                }`}
              />
              {isFocused && !isFilled && !disabled && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full bg-[#991B1B] nss-otp-caret"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* 6-segment animated progress bar */}
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5 pt-0.5" aria-hidden="true">
        {digits.map((digit, idx) => (
          <div
            key={`bar-${idx}`}
            className={`h-1 rounded-full transition-all duration-200 ${
              error
                ? 'bg-[#DC2626]/60'
                : digit
                ? isComplete
                  ? 'bg-[#15803D]'
                  : 'bg-[#991B1B]'
                : focusedIdx === idx
                ? 'bg-[#991B1B]/40'
                : 'bg-[#E2E8F0]'
            }`}
          />
        ))}
      </div>

      {helperText && (
        <p className="text-[13px] font-medium text-[#64748B]">{helperText}</p>
      )}
    </div>
  );
}
