export default function LoadingIndicator({ label = 'Loading...', fullScreen = false, size = 'md' }) {
  const ringSize =
    size === 'sm' ? 'w-5 h-5 border-2' : size === 'lg' ? 'w-10 h-10 border-[3px]' : 'w-7 h-7 border-[3px]';

  const content = (
    <div className="flex flex-col items-center justify-center gap-3 text-center">
      <span
        className={`inline-block rounded-full border-[#991B1B]/20 border-t-[#991B1B] animate-spin ${ringSize}`}
        role="status"
        aria-label={label || 'Loading'}
      />
      {label && <span className="text-xs sm:text-sm font-medium text-[#64748B]">{label}</span>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
        {content}
      </div>
    );
  }

  return <div className="py-10 px-4">{content}</div>;
}
