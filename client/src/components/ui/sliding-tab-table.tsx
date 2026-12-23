"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SlidingTab<V extends string = string> {
  value: V;
  label: string;
}

export interface SlidingTabColumn<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  hideOnMobile?: boolean;
  cell: (row: T) => ReactNode;
}

export interface SlidingTabTableProps<
  T extends { id: string | number; status?: string },
  V extends string = string,
> {
  rows?: T[];
  tabs?: SlidingTab<V>[];
  columns: SlidingTabColumn<T>[];
  /** Accessor returning the tab key value for a row (defaults to `row.status`). */
  getStatus?: (row: T) => string;
  /** Optional mobile card renderer shown below `md`. */
  renderMobileCard?: (row: T) => ReactNode;
  /** Controlled active tab. */
  value?: V;
  /** Initial tab when uncontrolled. */
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  title?: string;
  description?: string;
  summaryLabel?: string;
  summaryValue?: ReactNode;
  emptyMessage?: string;
  className?: string;
}

/** Table with animated sliding status tabs, live badge counts, and roving arrow-key focus. */
export default function SlidingTabTable<
  T extends { id: string | number; status?: string },
  V extends string = string,
>({
  rows = [],
  tabs = [],
  columns,
  getStatus = (row) => String(row.status ?? ""),
  renderMobileCard,
  value,
  defaultValue,
  onValueChange,
  title = "Records",
  description,
  summaryLabel,
  summaryValue,
  emptyMessage = "No records in this view.",
  className,
}: SlidingTabTableProps<T, V>) {
  const fallbackTab = (tabs[0]?.value ?? "all") as V;
  const [inner, setInner] = useState<V>(defaultValue ?? fallbackTab);
  const active = value ?? inner;
  const reduce = useReducedMotion();
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length };
    for (const r of rows) {
      const st = getStatus(r);
      c[st] = (c[st] ?? 0) + 1;
    }
    return c;
  }, [rows, getStatus]);

  const visible = useMemo(
    () => (active === "all" ? rows : rows.filter((r) => getStatus(r) === active)),
    [rows, active, getStatus],
  );

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.value === active),
  );

  const select = (v: V) => {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (!tabs.length) return;
    let n = i;
    if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = tabs.length - 1;
    else return;
    e.preventDefault();
    select(tabs[n].value);
    refs.current[n]?.focus();
  };

  return (
    <section
      className={cn(
        "w-full overflow-hidden rounded-[22px] border border-[#E3E7E4] bg-[#FDFDFC] text-card-foreground shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)]",
        className,
      )}
    >
      <div className="flex flex-col gap-3 px-4 pt-5 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-[15px] font-normal text-muted-foreground">{description}</p>}
        </div>
        {summaryValue !== undefined && (
          <div className="text-left sm:text-right">
            {summaryLabel && <p className="text-[13px] font-medium text-muted-foreground">{summaryLabel}</p>}
            <div className="text-lg font-semibold tabular-nums">{summaryValue}</div>
          </div>
        )}
      </div>

      {tabs.length > 0 && (
        <div
          role="tablist"
          aria-label={`${title} filter`}
          className="mt-4 flex gap-1 overflow-x-auto border-b border-border px-2 sm:px-4"
        >
          {tabs.map((t, i) => {
            const selected = i === activeIndex;
            return (
              <button
                key={t.value}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                id={`${base}-tab-${t.value}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`${base}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(t.value)}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  "relative inline-flex shrink-0 min-h-[44px] sm:min-h-[36px] items-center gap-2 rounded-t-md px-3 py-2 text-[14px] font-semibold cursor-pointer transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  selected ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px text-[13px] font-medium tabular-nums transition-colors",
                    selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {counts[t.value] ?? 0}
                </span>
                {selected && (
                  <motion.span
                    layoutId={`${base}-bar`}
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 40 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div id={`${base}-panel`} role="tabpanel" aria-labelledby={tabs.length ? `${base}-tab-${active}` : undefined}>
        {renderMobileCard && (
          <div className="md:hidden divide-y divide-border">
            {visible.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">{emptyMessage}</div>
            ) : (
              visible.map((r) => <div key={`mob-${r.id}`}>{renderMobileCard(r)}</div>)
            )}
          </div>
        )}

        <div className={cn("overflow-x-auto", renderMobileCard && "hidden md:block")}>
          <table className="w-full min-w-[560px] text-[15px] font-normal">
            <caption className="sr-only">
              {title}, {tabs[activeIndex]?.label ?? "All"}
            </caption>
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[13px] font-medium tracking-wide text-muted-foreground uppercase">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className={cn(
                      "px-4 py-2.5 font-medium sm:px-5",
                      c.align === "right" && "text-right",
                      c.hideOnMobile && "hidden md:table-cell",
                    )}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((r, i) => (
                  <motion.tr
                    key={r.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0 }}
                    transition={{ duration: 0.22, delay: reduce ? 0 : Math.min(i, 6) * 0.03 }}
                    className="border-b border-border transition-colors last:border-0 hover:bg-muted/50"
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          "px-4 py-3 sm:px-5",
                          c.align === "right" && "text-right tabular-nums",
                          c.hideOnMobile && "hidden md:table-cell",
                        )}
                      >
                        {c.cell(r)}
                      </td>
                    ))}
                  </motion.tr>
                ))}
              </AnimatePresence>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-12 text-center text-sm text-muted-foreground">
                    {emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
