import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import OverlayPortal, { getFocusableElements } from './OverlayPortal';

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl'
};

export default function GlassModal({
  open = false,
  onClose,
  title = '',
  subtitle = null,
  headerBadge = null,
  size = 'lg',
  busy = false,
  closeLabel = 'Close modal',
  labelledBy = null,
  describedBy = null,
  footer = null,
  hideHeader = false,
  panelClassName = '',
  bodyClassName = 'p-4 sm:p-6 space-y-4',
  children
}) {
  const autoTitleId = useId();
  const titleId = labelledBy || autoTitleId;
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const timer = requestAnimationFrame(() => {
      const focusables = getFocusableElements(panel);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        panel.focus({ preventScroll: true });
      }
    });

    const handleTabTrap = (e) => {
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusables = getFocusableElements(panelRef.current);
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

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.lg;

  return (
    <OverlayPortal
      open={open}
      onEscape={(e) => {
        e.stopPropagation();
        if (!busy) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={describedBy || undefined}
        onClick={() => {
          if (!busy) onClose?.();
        }}
        className="fixed inset-0 z-[var(--z-modal)] nss-glass-backdrop flex items-end sm:items-center justify-center p-2 sm:p-4 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          onClick={(e) => e.stopPropagation()}
          className={`nss-modal-enter nss-glass-surface w-full ${sizeClass} max-h-[90dvh] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden focus:outline-none ${panelClassName}`}
        >
          {!hideHeader && (
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E2E8F0]/80 bg-white/75 backdrop-blur-md">
              <div className="min-w-0 flex-1">
                {headerBadge && <div className="mb-1">{headerBadge}</div>}
                {title && (
                  <h2 id={titleId} className="text-[20px] font-semibold text-[#172033] leading-snug">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-[13px] font-medium text-[#64748B] mt-0.5 leading-relaxed">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => onClose?.()}
                aria-label={closeLabel}
                className="min-w-[44px] min-h-[44px] -mr-2 -my-1.5 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#172033] hover:bg-slate-100/80 disabled:opacity-40 cursor-pointer transition-colors shrink-0"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            </div>
          )}

          <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>
            {children}
          </div>

          {footer && (
            <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-[#E2E8F0]/80 bg-white/85 backdrop-blur-md pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </div>
      </div>
    </OverlayPortal>
  );
}
