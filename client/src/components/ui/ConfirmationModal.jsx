import { useId } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import GlassModal from './GlassModal';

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
  const titleId = useId();
  const descId = useId();
  const cfg = VARIANTS[variant] || VARIANTS.primary;
  const Icon = CustomIcon || cfg.Icon;

  return (
    <GlassModal
      open={Boolean(open)}
      onClose={onClose}
      busy={loading}
      size="md"
      labelledBy={titleId}
      describedBy={description ? descId : undefined}
      hideHeader
      bodyClassName="p-5 sm:p-6 space-y-4"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => onClose?.()}
            className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white/90 hover:bg-white disabled:opacity-50 text-xs sm:text-sm font-semibold text-[#475569] cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm?.()}
            className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold disabled:opacity-60 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 ${cfg.buttonClass}`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />}
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${cfg.badgeClass}`}
        >
          <Icon className="w-5 h-5" strokeWidth={1.75} />
        </div>

        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-bold text-[#172033] leading-snug">
            {title}
          </h2>
          {description && (
            <p id={descId} className="mt-1.5 text-sm text-[#475569] leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {details && (
        <div className="rounded-xl bg-[#F8FAFC]/90 border border-[#E2E8F0] px-4 py-3 text-xs text-[#172033] space-y-1.5">
          {details}
        </div>
      )}
    </GlassModal>
  );
}
