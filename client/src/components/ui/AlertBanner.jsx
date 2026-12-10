import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function AlertBanner({ type = 'error', children, className = '' }) {
  if (!children) return null;
  const isError = type === 'error';
  return (
    <div
      className={`rounded-xl border p-3.5 text-sm flex items-start gap-2.5 ${
        isError
          ? 'bg-red-50 border-red-200 text-red-800'
          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
      } ${className}`}
    >
      {isError ? (
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" strokeWidth={1.5} />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" strokeWidth={1.5} />
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
