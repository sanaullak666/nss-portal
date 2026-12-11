import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    Icon: CheckCircle2,
    border: 'border-[#BBF7D0]',
    iconBg: 'bg-[#DCFCE7] text-[#15803D]',
    accentBar: 'bg-[#15803D]',
    defaultTitle: 'Success'
  },
  error: {
    Icon: AlertCircle,
    border: 'border-[#FECACA]',
    iconBg: 'bg-[#FEE2E2] text-[#DC2626]',
    accentBar: 'bg-[#DC2626]',
    defaultTitle: 'Error'
  },
  warning: {
    Icon: AlertTriangle,
    border: 'border-[#FDE68A]',
    iconBg: 'bg-[#FEF3C7] text-[#D97706]',
    accentBar: 'bg-[#D97706]',
    defaultTitle: 'Attention'
  },
  info: {
    Icon: Info,
    border: 'border-[#BFDBFE]',
    iconBg: 'bg-[#DBEAFE] text-[#2563EB]',
    accentBar: 'bg-[#2563EB]',
    defaultTitle: 'Information'
  }
};

export default function ToastNotification({
  id,
  variant = 'info',
  title = '',
  message = '',
  duration = 4000,
  closing = false,
  onDismiss
}) {
  const cfg = TOAST_STYLES[variant] || TOAST_STYLES.info;
  const Icon = cfg.Icon;
  const resolvedTitle = title || cfg.defaultTitle;

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`${
        closing ? 'nss-toast-exit pointer-events-none' : 'nss-toast-enter pointer-events-auto'
      } relative overflow-hidden w-full rounded-xl bg-white border ${cfg.border} shadow-[0_12px_28px_-6px_rgba(15,23,42,0.14)] p-3.5 pb-4 flex items-start gap-3`}
    >
      <span className={`absolute left-0 top-0 bottom-0 w-1 ${cfg.accentBar}`} aria-hidden="true" />

      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${cfg.iconBg}`}>
        <Icon className="w-4 h-4" strokeWidth={1.85} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-[#172033] leading-snug">{resolvedTitle}</div>
        {message && (
          <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed break-words">{message}</p>
        )}
      </div>

      {onDismiss && !closing && (
        <button
          type="button"
          onClick={() => onDismiss(id)}
          aria-label="Dismiss notification"
          className="p-1 -mr-1 -mt-0.5 rounded-lg text-[#94A3B8] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]/30"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      )}

      {duration > 0 && !closing && (
        <span
          className={`nss-toast-progress absolute bottom-0 left-0 right-0 h-[2.5px] opacity-70 ${cfg.accentBar}`}
          style={{ animationDuration: `${duration}ms` }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
