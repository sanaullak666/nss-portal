export default function FieldLabel({ htmlFor, children, required = false, hint = null, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-2 mb-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-[#0F172A] leading-snug">
        {children}
        {required && <span className="text-[#C81E2B] ml-1">*</span>}
      </label>
      {hint && <span className="text-[11px] font-medium text-[#64748B] shrink-0">{hint}</span>}
    </div>
  );
}
