import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import StackedLayerDialog from '@/components/ui/stacked-layer-dialog';

const VARIANTS = {
  primary: {
    Icon: CheckCircle2,
    tone: 'default',
    buttonClass: 'bg-[#991B1B] hover:bg-[#B91C1C] focus-visible:ring-[#991B1B]/30'
  },
  danger: {
    Icon: AlertTriangle,
    tone: 'destructive',
    buttonClass: 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:ring-[#DC2626]/30'
  },
  warning: {
    Icon: ShieldAlert,
    tone: 'default',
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
  const cfg = VARIANTS[variant] || VARIANTS.primary;
  const Icon = CustomIcon || cfg.Icon;

  return (
    <StackedLayerDialog
      open={Boolean(open)}
      onOpenChange={(next) => {
        if (!next && !loading) onClose?.();
      }}
      trigger={null}
      size="md"
      tone={cfg.tone}
      closeOnBackdrop={!loading}
      showClose={!loading}
      icon={<Icon className="w-5 h-5" strokeWidth={1.75} />}
      title={title}
      description={description}
      footer={
        <>
          <button
            type="button"
            disabled={loading}
            onClick={() => onClose?.()}
            className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 text-xs sm:text-sm font-semibold text-[#475569] cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => onConfirm?.()}
            className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full text-white text-xs sm:text-sm font-semibold disabled:opacity-60 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 ${cfg.buttonClass}`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />}
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </>
      }
    >
      {details && (
        <div className="rounded-xl bg-[#F8FAFC]/90 border border-[#E2E8F0] px-4 py-3 text-xs text-[#172033] space-y-1.5">
          {details}
        </div>
      )}
    </StackedLayerDialog>
  );
}
