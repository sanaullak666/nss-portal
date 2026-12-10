import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export default function ModernSelect({
  id,
  name,
  value,
  onChange,
  placeholder = 'Select an option',
  options = [],
  groups = null,
  searchable = false,
  size = 'md',
  align = 'left',
  popoverMinWidth = false,
  highlightActive = false,
  error = false,
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (open && searchable) {
      setTimeout(() => searchRef.current?.focus(), 20);
    }
    if (!open) setQuery('');
  }, [open, searchable]);

  const normalizedOptions = useMemo(() => {
    return options.map((opt) =>
      typeof opt === 'string' ? { value: opt, label: opt } : opt
    );
  }, [options]);

  const matchedOption = useMemo(() => {
    if (groups) {
      for (const [, items] of groups) {
        for (const item of items) {
          const val = typeof item === 'string' ? item : item.value;
          const lbl = typeof item === 'string' ? item : item.label;
          if (val === value) return { value: val, label: lbl };
        }
      }
    }
    return normalizedOptions.find((o) => o.value === value) || null;
  }, [value, groups, normalizedOptions]);

  const selectedLabel = matchedOption ? matchedOption.label : value ? String(value) : '';
  const hasNonEmptySelection = Boolean(value !== '' && value !== null && value !== undefined);

  const filteredGroups = useMemo(() => {
    if (!groups) return null;
    const q = query.trim().toLowerCase();
    return groups
      .map(([groupName, items]) => {
        const list = items.map((item) =>
          typeof item === 'string' ? { value: item, label: item } : item
        );
        const matched = q
          ? list.filter(
              (o) =>
                o.label.toLowerCase().includes(q) ||
                groupName.toLowerCase().includes(q)
            )
          : list;
        return [groupName, matched];
      })
      .filter(([, matched]) => matched.length > 0);
  }, [groups, query]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [normalizedOptions, query]);

  const handleSelect = (nextValue) => {
    onChange?.({
      target: { name, value: nextValue, type: 'select-one' }
    });
    setOpen(false);
  };

  const sizeClass = size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm';

  const borderClass = error
    ? 'border-red-500 ring-2 ring-red-100 bg-white'
    : open
    ? 'border-[#0F1F5C] ring-2 ring-[#0F1F5C]/15 bg-white'
    : highlightActive && hasNonEmptySelection
    ? 'border-[#0F1F5C]/40 bg-[#EEF2FF]/60 hover:bg-[#EEF2FF]'
    : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] hover:bg-white';

  const labelTone = !selectedLabel
    ? 'text-[#94A3B8]'
    : highlightActive && hasNonEmptySelection
    ? 'text-[#0F1F5C] font-semibold'
    : hasNonEmptySelection
    ? 'text-[#0F172A] font-medium'
    : 'text-[#475569] font-medium';

  const alignClass =
    align === 'right' ? 'right-0 left-auto' : 'left-0 right-0';

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full rounded-lg border ${sizeClass} text-left flex items-center justify-between gap-2 transition-colors duration-150 focus:outline-none ${borderClass} ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span className={`truncate ${labelTone}`}>
          {selectedLabel || placeholder}
        </span>
        <ChevronDown
          className={`${size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#64748B] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0F1F5C]' : ''
          }`}
          strokeWidth={1.75}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={id}
          className={`absolute ${alignClass} ${
            popoverMinWidth ? 'min-w-[170px]' : ''
          } z-50 mt-1.5 rounded-xl bg-white border border-[#E2E8F0] shadow-[0_14px_34px_-4px_rgba(15,23,42,0.16)] overflow-hidden`}
        >
          {searchable && (
            <div className="p-2 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-2.5" strokeWidth={1.5} />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type to search..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#0F1F5C]"
                />
              </div>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {filteredGroups ? (
              filteredGroups.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[#64748B]">
                  No matching departments found
                </div>
              ) : (
                filteredGroups.map(([groupName, items]) => (
                  <div key={groupName} className="pb-1.5 last:pb-0">
                    <div className="px-2.5 py-1.5 text-[11px] font-mono font-semibold uppercase tracking-wide text-[#0F1F5C] bg-[#EEF2FF]/70 rounded-md mb-1">
                      {groupName}
                    </div>
                    {items.map((opt) => {
                      const active = opt.value === value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelect(opt.value)}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EEF2FF] text-[#0F1F5C] font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {active && <Check className="w-4 h-4 text-[#0F1F5C] shrink-0" strokeWidth={2} />}
                        </button>
                      );
                    })}
                  </div>
                ))
              )
            ) : filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[#64748B]">
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#EEF2FF] text-[#0F1F5C] font-semibold'
                        : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active && <Check className="w-4 h-4 text-[#0F1F5C] shrink-0" strokeWidth={2} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
