"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CornerDownLeft, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

const DEFAULTS = [
  "Corbel Sales Dashboard",
  "Liquid Glass Button",
  "Dynamic Island",
  "Theme Reveal Toggle",
  "Split-Flap Text",
  "Orbit CTA",
  "Ring Stats",
];

export interface MorphSearchProps {
  /** Things to suggest while typing. */
  suggestions?: string[];
  placeholder?: string;
  onSearch?: (query: string) => void;
  size?: "sm" | "md";
  align?: "center" | "right";
  showPickedHint?: boolean;
  clearOnSelect?: boolean;
  openWidthClassName?: string;
  className?: string;
}

/** A round search button that springs open into a full search field with live, keyboard-navigable suggestions. */
export function MorphSearch({
  suggestions = DEFAULTS,
  placeholder = "Search components…",
  onSearch,
  size = "md",
  align = "center",
  showPickedHint = true,
  clearOnSelect = false,
  openWidthClassName = "w-full",
  className,
}: MorphSearchProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();

  const isSmall = size === "sm";

  const results = useMemo(
    () =>
      q
        ? suggestions.filter((s) => s.toLowerCase().includes(q.toLowerCase())).slice(0, 5)
        : suggestions.slice(0, 4),
    [q, suggestions],
  );

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => input.current?.focus(), 120);
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", away);
    };
  }, [open]);

  const choose = (value: string) => {
    if (!value.trim()) return;
    setPicked(value);
    setQ(clearOnSelect ? "" : value);
    onSearch?.(value);
    setOpen(false);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => Math.min(results.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      choose(results[hi] ?? q);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const mark = (s: string) => {
    const i = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return s;
    return (
      <>
        {s.slice(0, i)}
        <mark className="rounded-sm bg-foreground/10 text-foreground">{s.slice(i, i + q.length)}</mark>
        {s.slice(i + q.length)}
      </>
    );
  };

  return (
    <div
      ref={root}
      className={cn(
        "relative flex w-full max-w-md",
        isSmall ? "h-10" : "h-14",
        align === "right" ? "justify-end" : "justify-center",
        className,
      )}
    >
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
        className={cn(
          "relative z-10 flex items-center overflow-hidden border bg-card shadow-sm",
          isSmall ? "h-10" : "h-14",
          open ? openWidthClassName : isSmall ? "w-10" : "w-14",
        )}
        style={{ borderRadius: isSmall ? 20 : 28 }}
      >
        {!open ? (
          <motion.button
            layout="position"
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open search"
            whileTap={{ scale: 0.9 }}
            className={cn(
              "grid shrink-0 place-items-center cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isSmall ? "size-10" : "size-14",
            )}
          >
            <Search className={isSmall ? "size-4" : "size-5"} />
          </motion.button>
        ) : (
          <>
            <motion.span
              layout="position"
              className={cn(
                "grid shrink-0 place-items-center text-muted-foreground",
                isSmall ? "size-10" : "size-14",
              )}
            >
              <Search className={isSmall ? "size-4" : "size-5"} />
            </motion.span>
            <motion.input
              ref={input}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.1 } }}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setHi(0);
              }}
              onKeyDown={onKey}
              placeholder={placeholder}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={results[hi] ? `${listId}-${hi}` : undefined}
              className={cn(
                "h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground",
                isSmall ? "text-xs sm:text-sm" : "text-[15px]",
              )}
            />
            <motion.button
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1, transition: { delay: 0.15 } }}
              type="button"
              onClick={() => (q ? setQ("") : setOpen(false))}
              aria-label={q ? "Clear search" : "Close search"}
              className={cn(
                "grid shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer",
                isSmall ? "mr-1.5 size-7" : "mr-3 size-8",
              )}
            >
              <X className="size-4" />
            </motion.button>
          </>
        )}
      </motion.div>

      <AnimatePresence>
        {open && results.length > 0 && (
          <motion.ul
            id={listId}
            role="listbox"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "absolute z-30 overflow-hidden rounded-2xl border bg-card p-1.5 shadow-lg",
              isSmall ? "top-12 min-w-[260px]" : "top-16",
              align === "right" ? "right-0 left-auto w-full" : "right-0 left-0",
            )}
          >
            {results.map((r, i) => (
              <li
                key={r}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === hi}
                onPointerEnter={() => setHi(i)}
                onClick={() => choose(r)}
                className="relative flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm"
              >
                {i === hi && (
                  <motion.span
                    layoutId={`${listId}-hi`}
                    className="absolute inset-0 rounded-xl bg-muted"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  />
                )}
                <Search className="relative size-4 text-muted-foreground" />
                <span className="relative flex-1 truncate">{mark(r)}</span>
                {i === hi && <CornerDownLeft className="relative size-3.5 text-muted-foreground" />}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPickedHint && picked && !open && (
          <motion.p
            key={picked}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cn("absolute text-sm text-muted-foreground", isSmall ? "top-12" : "top-16")}
          >
            Searching for <span className="font-medium text-foreground">{picked}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

export default MorphSearch;
