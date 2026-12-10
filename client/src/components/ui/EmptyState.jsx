export default function EmptyState({ icon: Icon = null, title, description = null, action = null }) {
  return (
    <div className="py-10 px-6 text-center flex flex-col items-center justify-center gap-2.5">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#0F1F5C] border border-[#0F1F5C]/10 flex items-center justify-center mb-1">
          <Icon className="w-5 h-5" strokeWidth={1.5} />
        </div>
      )}
      <div className="text-sm font-semibold text-[#0F172A]">{title}</div>
      {description && <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
