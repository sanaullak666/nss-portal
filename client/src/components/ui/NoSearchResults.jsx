import { RotateCcw, SearchX } from 'lucide-react';
import EmptyState from './EmptyState';

export default function NoSearchResults({
  title = 'No results match your search',
  description = 'Try clearing active filters or adjusting your search keywords to see more records.',
  onReset = null,
  resetLabel = 'Reset Search & Filters',
  className = ''
}) {
  return (
    <EmptyState
      icon={SearchX}
      title={title}
      description={description}
      className={className}
      action={
        onReset ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]/30"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
            {resetLabel}
          </button>
        ) : null
      }
    />
  );
}
