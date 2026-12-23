import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import OverlayPortal, { getFocusableElements } from './OverlayPortal';

export default function GlassBottomSheet({
  open = false,
  onClose,
  title = '',
  subtitle = null,
  busy = false,
  ariaRole = 'dialog',
  bodyClassName = '',
  children
}) {
  const titleId = useId();
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const sheet = sheetRef.current;
    if (!sheet) return undefined;

    const timer = requestAnimationFrame(() => {
      const focusables = getFocusableElements(sheet);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        sheet.focus({ preventScroll: true });
      }
    });

    const handleTabTrap = (e) => {
      if (e.key !== 'Tab' || !sheetRef.current) return;
      const focusables = getFocusableElements(sheetRef.current);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTabTrap);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', handleTabTrap);
    };
  }, [open]);

  if (!open) return null;

  return (
    <OverlayPortal
      open={open}
      onEscape={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        if (!busy) onClose?.();
      }}
    >
      <div
        role={ariaRole}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        onClick={() => {
          if (!busy) onClose?.();
        }}
        className="fixed inset-0 z-[var(--z-sheet)] nss-glass-backdrop flex items-end justify-center"
      >
        <div
          ref={sheetRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className="nss-sheet-enter nss-glass-surface w-full max-w-lg max-h-[85dvh] rounded-t-[28px] flex flex-col overflow-hidden focus:outline-none pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {/* Drag Handle */}
          <div className="pt-2.5 pb-1 flex justify-center shrink-0">
            <span className="w-10 h-1.5 rounded-full bg-slate-300/90" aria-hidden="true" />
          </div>

          {(title || subtitle) && (
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-2.5 border-b border-[#E2E8F0]/80">
              <div className="min-w-0 flex-1">
                {title && (
                  <h2 id={titleId} className="text-[20px] font-semibold text-[#172033] leading-snug truncate">
                    {title}
                  </h2>
                )}
                {subtitle && <p className="text-[13px] font-medium text-[#64748B] mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onClose?.()}
                aria-label="Close sheet"
                className="min-w-[44px] min-h-[44px] -mr-2 -my-2 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#172033] hover:bg-slate-100/80 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>
            {children}
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
