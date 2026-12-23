"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FacetColumn<T> {
  key: keyof T & string;
  header: string;
  /** Custom cell; defaults to the raw value. */
  cell?: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "left" | "right";
  /** Offer this column's values as filter chips. */
  facet?: boolean;
  /** Hide on small screens. */
  hideOnMobile?: boolean;
}

export interface FacetDataTableProps<T extends { id: string | number }> {
  data: T[];
  columns: FacetColumn<T>[];
  pageSize?: number;
  /** Columns the search box looks through; defaults to all. */
  searchKeys?: (keyof T & string)[];
  caption?: string;
  emptyMessage?: string;
  className?: string;
}

type Sort<T> = { key: keyof T & string; dir: "asc" | "desc" } | null;

/** A data table with search, sortable headers, facet chips per column and pagination; scrolls sideways on small screens. */
export default function FacetDataTable<T extends { id: string | number }>({
  data,
  columns,
  pageSize = 6,
  searchKeys,
  caption = "Records",
  emptyMessage = "No results. Try another search or clear a filter.",
  className,
}: FacetDataTableProps<T>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort<T>>(null);
  const [facets, setFacets] = useState<Record<string, string | null>>({});
  const [page, setPage] = useState(0);
  const searchId = useId();

  const facetCols = useMemo(() => columns.filter((c) => c.facet), [columns]);
  const options = useMemo(
    () =>
      Object.fromEntries(
        facetCols.map((c) => [
          c.key,
          [
            ...new Set(
              data
                .map((r) => r[c.key])
                .filter((v) => v !== null && v !== undefined && String(v).trim() !== "")
                .map((v) => String(v)),
            ),
          ].sort(),
        ]),
      ),
    [data, facetCols],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const keys = searchKeys ?? columns.map((c) => c.key);
    let out = data.filter(
      (r) =>
        (!q || keys.some((k) => String(r[k] ?? "").toLowerCase().includes(q))) &&
        Object.entries(facets).every(([k, v]) => !v || String(r[k as keyof T] ?? "") === v),
    );
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        const c =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
        return sort.dir === "asc" ? c : -c;
      });
    }
    return out;
  }, [data, columns, query, facets, sort, searchKeys]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = rows.slice(current * pageSize, current * pageSize + pageSize);
  const reset = () => setPage(0);

  const cycleSort = (key: keyof T & string) => {
    setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null));
    reset();
  };

  return (
    <div className={cn("grid w-full gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm", className)}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={searchId} className="sr-only">
          Search {caption.toLowerCase()}
        </label>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
            placeholder="Search…"
            className="h-10 sm:h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-[16px] sm:text-[15px] font-normal outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {facetCols.map((c) => (
          <div key={c.key} role="group" aria-label={`Filter by ${c.header}`} className="flex flex-wrap items-center gap-1">
            {options[c.key]?.map((v) => {
              const on = facets[c.key] === v;
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setFacets((f) => ({ ...f, [c.key]: on ? null : v }));
                    reset();
                  }}
                  className={cn(
                    "inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1 rounded-full border px-3 text-[13px] font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    on ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {v}
                  {on && <X className="size-3" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[560px] border-collapse text-[15px] font-normal">
          <caption className="sr-only">
            {caption}, {rows.length} results
          </caption>
          <thead className="bg-muted/50 text-left text-[13px] font-medium text-muted-foreground">
            <tr>
              {columns.map((c) => {
                const dir = sort?.key === c.key ? sort.dir : null;
                const Icon = dir === "asc" ? ArrowUp : dir === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                    className={cn(
                      "h-10 px-3 font-medium",
                      c.align === "right" && "text-right",
                      c.hideOnMobile && "max-sm:hidden",
                    )}
                  >
                    {c.sortable ? (
                      <button
                        type="button"
                        onClick={() => cycleSort(c.key)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md cursor-pointer hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          c.align === "right" && "flex-row-reverse",
                          dir && "text-foreground",
                        )}
                      >
                        {c.header}
                        <Icon className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-border transition-colors hover:bg-muted/40">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "h-11 px-3",
                      c.align === "right" && "text-right tabular-nums",
                      c.hideOnMobile && "max-sm:hidden",
                    )}
                  >
                    {c.cell ? c.cell(r) : String(r[c.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-[13px] font-medium text-muted-foreground">
        <p className="tabular-nums" aria-live="polite">
          {rows.length ? `${current * pageSize + 1}–${Math.min((current + 1) * pageSize, rows.length)} of ${rows.length}` : "0 results"}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage(current - 1)}
            disabled={current === 0}
            aria-label="Previous page"
            className="grid size-11 sm:size-9 place-items-center rounded-full border border-border cursor-pointer hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <span className="px-2 tabular-nums">
            Page {current + 1} of {pages}
          </span>
          <button
            type="button"
            onClick={() => setPage(current + 1)}
            disabled={current >= pages - 1}
            aria-label="Next page"
            className="grid size-11 sm:size-9 place-items-center rounded-full border border-border cursor-pointer hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </div>
  );
}
