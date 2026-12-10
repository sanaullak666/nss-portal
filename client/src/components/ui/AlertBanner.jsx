import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const STYLES = {
  error: 'bg-red-50 border-red-200 text-red-800',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  warning: 'bg-amber-50 border-amber-200 text-amber-900',
  info: 'bg-[#EEF2FF] border-[#0F1F5C]/15 text-[#0F1F5C]'
};

const ICONS = {
  error: { Icon: AlertCircle, color: 'text-red-600' },
  success: { Icon: CheckCircle2, color: 'text-emerald-600' },
  warning: { Icon: AlertTriangle, color: 'text-amber-700' },
  info: { Icon: Info, color: 'text-[#0F1F5C]' }
};

export default function AlertBanner({ type = 'error', children, className = '' }) {
  if (!children) return null;
  const { Icon, color } = ICONS[type] || ICONS.error;
  return (
    <div className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${STYLES[type] || STYLES.error} ${className}`}>
      <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${color}`} strokeWidth={1.5} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
