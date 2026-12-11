export default function EmptyState({
  icon: Icon = null,
  title,
  description = null,
  action = null,
  className = ''
}) {
  return (
    <div className={`py-11 px-6 text-center flex flex-col items-center justify-center gap-3 ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center justify-center shadow-2xs">
          <Icon className="w-5 h-5" strokeWidth={1.65} />
        </div>
      )}
      <div className="space-y-1">
        <div className="text-sm sm:text-base font-semibold text-[#172033]">{title}</div>
        {description && (
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
