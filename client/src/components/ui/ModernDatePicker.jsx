import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import GlassPopover from './GlassPopover';
import GlassBottomSheet from './GlassBottomSheet';
import { useIsMobile } from './OverlayPortal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(str) {
  if (!str || typeof str !== 'string') return null;
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function toIso(year, monthIdx, day) {
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function formatReadable(iso) {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ModernDatePicker({
  id,
  name,
  label,
  value = '',
  onChange,
  required = false,
  minDate = '1950-01-01',
  maxDate = null,
  defaultViewYear = null,
  error = '',
  helperText = null,
  disabled = false
}) {
  const [open, setOpen] = useState(false);
  const [panelMode, setPanelMode] = useState('days');
  const isMobile = useIsMobile();
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  const selectedDate = parseIsoDate(value);
  const minParsed = parseIsoDate(minDate);
  const maxParsed = parseIsoDate(maxDate);
  const today = new Date();
  const initialDate =
    selectedDate || (defaultViewYear ? new Date(defaultViewYear, 0, 1) : today);

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (open) {
      const target = selectedDate || (defaultViewYear ? new Date(defaultViewYear, 0, 1) : new Date());
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
      setPanelMode('days');
    }
  }, [open]);

  const yearOptions = useMemo(() => {
    const minY = minParsed ? minParsed.getFullYear() : 1950;
    const maxY = maxParsed ? maxParsed.getFullYear() : today.getFullYear() + 3;
    const list = [];
    for (let y = maxY; y >= minY; y -= 1) {
      list.push(y);
    }
    return list;
  }, [minParsed, maxParsed]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const isDisabledDay = (day) => {
    const candidate = toIso(viewYear, viewMonth, day);
    if (minDate && candidate < minDate) return true;
    if (maxDate && candidate > maxDate) return true;
    return false;
  };

  const emitDate = (isoVal) => {
    onChange?.({
      target: { name, value: isoVal, type: 'date' }
    });
    setOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus?.({ preventScroll: true });
    });
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const hasError = Boolean(error);
  const readable = formatReadable(value);
  const isFloating = open || Boolean(readable);

  const calendarContent = (
    <div className={isMobile ? 'p-4 space-y-3' : 'p-3.5 space-y-3'}>
      {/* Header Month & Year Toggle */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Previous month"
          className="min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] flex items-center justify-center rounded-xl md:rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPanelMode((m) => (m === 'months' ? 'days' : 'months'))}
            className={`inline-flex items-center gap-1 px-3 md:px-2.5 min-h-[44px] md:min-h-[32px] rounded-xl md:rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              panelMode === 'months'
                ? 'bg-[#991B1B] text-white'
                : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] hover:border-[#991B1B]'
            }`}
          >
            {MONTHS[viewMonth]}
            <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => setPanelMode((m) => (m === 'years' ? 'days' : 'years'))}
            className={`inline-flex items-center gap-1 px-3 md:px-2.5 min-h-[44px] md:min-h-[32px] rounded-xl md:rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
              panelMode === 'years'
                ? 'bg-[#991B1B] text-white'
                : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] hover:border-[#991B1B]'
            }`}
          >
            {viewYear}
            <ChevronDown className="w-3 h-3" strokeWidth={1.75} />
          </button>
        </div>

        <button
          type="button"
          onClick={nextMonth}
          aria-label="Next month"
          className="min-w-[44px] min-h-[44px] md:min-w-[34px] md:min-h-[34px] flex items-center justify-center rounded-xl md:rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>

      {panelMode === 'months' ? (
        <div className="grid grid-cols-3 gap-1.5 py-1">
          {MONTHS_SHORT.map((m, idx) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setViewMonth(idx);
                setPanelMode('days');
              }}
              className={`min-h-[44px] md:min-h-[34px] rounded-xl md:rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                idx === viewMonth
                  ? 'bg-[#991B1B] text-white'
                  : 'text-[#172033] bg-[#F8FAFC] hover:bg-[#FEF2F2] hover:text-[#991B1B]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      ) : panelMode === 'years' ? (
        <div className="grid grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pr-1 py-1">
          {yearOptions.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => {
                setViewYear(y);
                setPanelMode('days');
              }}
              className={`min-h-[44px] md:min-h-[34px] rounded-xl md:rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                y === viewYear
                  ? 'bg-[#991B1B] text-white'
                  : 'text-[#172033] bg-[#F8FAFC] hover:bg-[#FEF2F2] hover:text-[#991B1B]'
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 text-center text-[13px] font-medium text-[#64748B]">
            {DAYS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {calendarCells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              const iso = toIso(viewYear, viewMonth, day);
              const isSelected = value === iso;
              const isToday = iso === toIso(today.getFullYear(), today.getMonth(), today.getDate());
              const dayDisabled = isDisabledDay(day);
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={dayDisabled}
                  onClick={() => emitDate(iso)}
                  className={`min-h-[44px] md:min-h-0 md:h-8 w-full rounded-xl md:rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    dayDisabled
                      ? 'text-[#CBD5E1] cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#991B1B] text-white font-semibold cursor-pointer'
                      : isToday
                      ? 'border border-[#991B1B] text-[#991B1B] font-semibold hover:bg-[#FEF2F2] cursor-pointer'
                      : 'text-[#172033] hover:bg-[#F8FAFC] cursor-pointer'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Footer Quick Actions */}
      <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => emitDate('')}
          className="px-3 min-h-[44px] md:min-h-[30px] rounded-xl md:rounded-md text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] font-medium cursor-pointer"
        >
          Clear
        </button>
        <button
          type="button"
          disabled={Boolean(maxDate && toIso(today.getFullYear(), today.getMonth(), today.getDate()) > maxDate)}
          onClick={() => emitDate(toIso(today.getFullYear(), today.getMonth(), today.getDate()))}
          className="px-3 min-h-[44px] md:min-h-[30px] rounded-xl md:rounded-md text-[#991B1B] hover:bg-[#FEF2F2] disabled:opacity-40 font-semibold cursor-pointer"
        >
          Today
        </button>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((p) => !p)}
        className={`relative w-full min-h-[50px] rounded-xl border px-3.5 pt-5 pb-1.5 pr-10 text-left transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#991B1B]/30 ${
          disabled
            ? 'bg-[#F8FAFC] border-[#E2E8F0] cursor-not-allowed opacity-70'
            : hasError
            ? 'bg-[#FEF2F2]/40 border-[#DC2626] ring-2 ring-[#DC2626]/15 cursor-pointer'
            : open
            ? 'bg-white border-[#991B1B] ring-2 ring-[#991B1B]/15 cursor-pointer'
            : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] cursor-pointer'
        }`}
      >
        <span
          className={`pointer-events-none absolute left-3.5 transition-all duration-150 select-none ${
            isFloating
              ? `top-1.5 text-[12px] font-medium leading-tight ${
                  hasError ? 'text-[#DC2626]' : open ? 'text-[#991B1B]' : 'text-[#64748B]'
                }`
              : 'top-1/2 -translate-y-1/2 text-[14px] font-semibold text-[#64748B]'
          }`}
        >
          {label}
          {required && <span className="text-[#DC2626] ml-0.5">*</span>}
        </span>

        <span className={`block text-[16px] sm:text-[15px] font-normal truncate tabular-nums ${readable ? 'text-[#172033]' : 'text-transparent'}`}>
          {readable || 'Select date'}
        </span>

        <CalendarDays
          className={`w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 ${
            hasError ? 'text-[#DC2626]' : open ? 'text-[#991B1B]' : 'text-[#64748B]'
          }`}
          strokeWidth={1.6}
        />
      </button>

      {open &&
        (isMobile ? (
          <GlassBottomSheet
            open={open}
            onClose={() => setOpen(false)}
            title={label || 'Select Date'}
          >
            {calendarContent}
          </GlassBottomSheet>
        ) : (
          <GlassPopover
            open={open}
            anchorRef={triggerRef}
            onClose={() => setOpen(false)}
            role="dialog"
            minWidth={304}
            maxWidth={340}
            preferredMaxHeight={420}
          >
            {calendarContent}
          </GlassPopover>
        ))}

      {((typeof error === 'string' && error) || helperText) && (
        <p className={`mt-1.5 px-1 text-xs font-medium ${typeof error === 'string' && error ? 'text-[#DC2626]' : 'text-[#64748B]'}`}>
          {(typeof error === 'string' && error) || helperText}
        </p>
      )}
    </div>
  );
}
