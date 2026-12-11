import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, X } from 'lucide-react';

const VARIANTS = {
  primary: {
    Icon: CheckCircle2,
    badgeClass: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
    buttonClass: 'bg-[#991B1B] hover:bg-[#B91C1C] focus-visible:ring-[#991B1B]/30'
  },
  danger: {
    Icon: AlertTriangle,
    badgeClass: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    buttonClass: 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:ring-[#DC2626]/30'
  },
  warning: {
    Icon: ShieldAlert,
    badgeClass: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
    buttonClass: 'bg-[#D97706] hover:bg-[#B45309] focus-visible:ring-[#D97706]/30'
  }
};

export default function ConfirmationModal({
  open = false,
  onClose,
  onConfirm,
  variant = 'primary',
  title,
  description = '',
  details = null,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
  icon: CustomIcon = null
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  const cfg = VARIANTS[variant] || VARIANTS.primary;
  const Icon = CustomIcon || cfg.Icon;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby={description ? 'confirm-modal-desc' : undefined}
      onClick={() => {
        if (!loading) onClose?.();
      }}
    >
      <div
        className="nss-modal-enter w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_20px_48px_-8px_rgba(15,23,42,0.24)] p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${cfg.badgeClass}`}
          >
            <Icon className="w-5 h-5" strokeWidth={1.75} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 id="confirm-modal-title" className="text-base font-bold text-[#172033] leading-snug">
                {title}
              </h2>
              <button
                type="button"
                disabled={loading}
                onClick={() => onClose?.()}
                aria-label="Close confirmation dialog"
                className="p-1 -mr-1 -mt-1 rounded-lg text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
            {description && (
              <p id="confirm-modal-desc" className="mt-1.5 text-sm text-[#64748B] leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        {details && (
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 text-xs text-[#172033] space-y-1.5">
            {details}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
          <button
            type="button"
            disabled={loading}
            onClick={() => onClose?.()}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 text-xs sm:text-sm font-semibold text-[#475569] cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm?.()}
            className={`w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold disabled:opacity-60 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 ${cfg.buttonClass}`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />}
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
