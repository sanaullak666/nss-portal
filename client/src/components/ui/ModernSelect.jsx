import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export default function ModernSelect({
  id,
  name,
  label = null,
  required = false,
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
  error = '',
  helperText = null,
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const flatVisibleOptions = useMemo(() => {
    if (filteredGroups) {
      return filteredGroups.flatMap(([, items]) => items);
    }
    return filteredOptions;
  }, [filteredGroups, filteredOptions]);

  useEffect(() => {
    if (open) {
      const currentIdx = flatVisibleOptions.findIndex((o) => o.value === value);
      setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      if (searchable) {
        setTimeout(() => searchRef.current?.focus(), 20);
      }
    } else {
      setQuery('');
      setActiveIndex(-1);
    }
  }, [open, searchable]);

  useEffect(() => {
    if (open && activeIndex >= 0 && optionRefs.current[activeIndex]) {
      optionRefs.current[activeIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  const handleSelect = (nextValue) => {
    onChange?.({
      target: { name, value: nextValue, type: 'select-one' }
    });
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatVisibleOptions.length === 0 ? -1 : (prev + 1) % flatVisibleOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatVisibleOptions.length === 0
          ? -1
          : prev <= 0
          ? flatVisibleOptions.length - 1
          : prev - 1
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (flatVisibleOptions.length > 0) setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (flatVisibleOptions.length > 0) setActiveIndex(flatVisibleOptions.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && flatVisibleOptions[activeIndex]) {
        handleSelect(flatVisibleOptions[activeIndex].value);
      }
    }
  };

  const hasError = Boolean(error);
  const isFloating = Boolean(label) && (open || Boolean(selectedLabel));
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-1.5 text-xs min-h-[36px] rounded-lg'
      : label
      ? 'px-3.5 pt-5 pb-1.5 text-sm min-h-[50px] rounded-xl'
      : 'px-3.5 py-3 text-sm min-h-[48px] rounded-xl';

  const borderClass = hasError
    ? 'border-[#DC2626] ring-2 ring-[#DC2626]/15 bg-[#FEF2F2]/40'
    : open
    ? 'border-[#991B1B] ring-2 ring-[#991B1B]/15 bg-white'
    : highlightActive && hasNonEmptySelection
    ? 'border-[#991B1B]/45 bg-[#FEF2F2]/60 hover:bg-[#FEF2F2]'
    : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]';

  const alignClass = align === 'right' ? 'right-0 left-auto' : 'left-0 right-0';

  let runningIndex = -1;

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`relative w-full border ${sizeClass} text-left flex items-center justify-between gap-2 transition-all duration-150 focus:outline-none ${borderClass} ${
          disabled ? 'opacity-65 cursor-not-allowed bg-[#F8FAFC]' : 'cursor-pointer'
        }`}
      >
        {label ? (
          <>
            <span
              className={`pointer-events-none absolute left-3.5 transition-all duration-150 select-none ${
                isFloating
                  ? `top-1.5 text-[11px] font-semibold leading-tight ${
                      hasError ? 'text-[#DC2626]' : open ? 'text-[#991B1B]' : 'text-[#64748B]'
                    }`
                  : 'top-1/2 -translate-y-1/2 text-sm font-medium text-[#64748B]'
              }`}
            >
              {label}
              {required && <span className="text-[#DC2626] ml-0.5">*</span>}
            </span>
            <span className={`truncate ${selectedLabel ? 'text-[#172033] font-medium' : 'text-transparent'}`}>
              {selectedLabel || placeholder}
            </span>
          </>
        ) : (
          <span
            className={`truncate ${
              !selectedLabel
                ? 'text-[#64748B]'
                : highlightActive && hasNonEmptySelection
                ? 'text-[#991B1B] font-semibold'
                : hasNonEmptySelection
                ? 'text-[#172033] font-medium'
                : 'text-[#64748B] font-medium'
            }`}
          >
            {selectedLabel || placeholder}
          </span>
        )}
        <ChevronDown
          className={`${size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-[#64748B] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#991B1B]' : ''
          }`}
          strokeWidth={1.75}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-labelledby={id}
          className={`absolute ${alignClass} ${
            popoverMinWidth ? 'min-w-[180px]' : ''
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
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder="Type to search..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#172033] placeholder-[#94A3B8] focus:outline-none focus:border-[#991B1B]"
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
                    <div className="px-2.5 py-1 text-[11px] font-mono font-semibold uppercase tracking-wide text-[#991B1B] bg-[#FEF2F2] rounded-md mb-1">
                      {groupName}
                    </div>
                    {items.map((opt) => {
                      runningIndex += 1;
                      const idx = runningIndex;
                      const selected = opt.value === value;
                      const highlighted = idx === activeIndex;
                      return (
                        <button
                          key={opt.value}
                          ref={(el) => {
                            optionRefs.current[idx] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect(opt.value)}
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#FEF2F2] text-[#991B1B] font-semibold'
                              : highlighted
                              ? 'bg-[#F8FAFC] text-[#172033]'
                              : 'text-[#172033] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="truncate">{opt.label}</span>
                          {selected && <Check className="w-4 h-4 text-[#991B1B] shrink-0" strokeWidth={2} />}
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
                runningIndex += 1;
                const idx = runningIndex;
                const selected = opt.value === value;
                const highlighted = idx === activeIndex;
                return (
                  <button
                    key={String(opt.value)}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#FEF2F2] text-[#991B1B] font-semibold'
                        : highlighted
                        ? 'bg-[#F8FAFC] text-[#172033]'
                        : 'text-[#172033] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {selected && <Check className="w-4 h-4 text-[#991B1B] shrink-0" strokeWidth={2} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {((typeof error === 'string' && error) || helperText) && (
        <p className={`mt-1.5 px-1 text-xs font-medium ${typeof error === 'string' && error ? 'text-[#DC2626]' : 'text-[#64748B]'}`}>
          {(typeof error === 'string' && error) || helperText}
        </p>
      )}
    </div>
  );
}
