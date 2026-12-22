"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface DialogApi {
  close: () => void;
}

type Slot = ReactNode | ((api: DialogApi) => ReactNode);

export interface StackedLayerDialogProps {
  /** Controlled open state. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Label of the built-in trigger button. Pass null to render no trigger (fully controlled). */
  trigger?: ReactNode | null;
  triggerClassName?: string;
  title: ReactNode;
  description?: ReactNode;
  /** Small icon shown beside the title. */
  icon?: ReactNode;
  /** Body content, or a function that receives `{ close }`. */
  children?: Slot;
  /** Footer actions, or a function that receives `{ close }`. */
  footer?: Slot;
  size?: "sm" | "md" | "lg";
  /** "destructive" tints the icon and announces the dialog as an alert. */
  tone?: "default" | "destructive";
  closeOnBackdrop?: boolean;
  showClose?: boolean;
  className?: string;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

const StackContext = createContext<{ register: () => () => void } | null>(null);

const noopSubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

const SIZES = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-lg" };

/**
 * A modal dialog that can open on top of another dialog. The dialog underneath scales back and
 * dims, focus is trapped in the top layer, Escape closes one layer at a time and page scroll is locked.
 */
export default function StackedLayerDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  trigger = "Open dialog",
  triggerClassName,
  title,
  description,
  icon,
  children,
  footer,
  size = "md",
  tone = "default",
  closeOnBackdrop = true,
  showClose = true,
  className,
}: StackedLayerDialogProps) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const open = openProp ?? innerOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) setInnerOpen(next);
      onOpenChange?.(next);
    },
    [openProp, onOpenChange],
  );
  const close = useCallback(() => setOpen(false), [setOpen]);

  const mounted = useMounted();
  const reduce = useReducedMotion();
  const parent = useContext(StackContext);
  const [children_, setChildren] = useState(0);
  const isTop = children_ === 0;
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  const register = useCallback(() => {
    setChildren((c) => c + 1);
    return () => setChildren((c) => Math.max(0, c - 1));
  }, []);
  const ctx = useMemo(() => ({ register }), [register]);

  // Tell the dialog underneath that a layer is open on top of it.
  useEffect(() => {
    if (!open || !parent) return;
    return parent.register();
  }, [open, parent]);

  // Lock page scroll (only the bottom-most dialog does this).
  useEffect(() => {
    if (!open || parent) return;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevPadding = body.style.paddingRight;
    const gap = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (gap > 0) body.style.paddingRight = `${gap}px`;
    return () => {
      body.style.overflow = prevOverflow;
      body.style.paddingRight = prevPadding;
    };
  }, [open, parent]);

  // Move focus in on open and give it back on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const first =
        panel.querySelector<HTMLElement>("[data-autofocus]") ??
        panel.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel).focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(raf);
      const back = previous && previous !== document.body ? previous : triggerRef.current;
      // Wait a frame so a dialog underneath is no longer inert when focus goes back to it.
      requestAnimationFrame(() => back?.focus({ preventScroll: true }));
    };
  }, [open]);

  // Escape and focus trap, for the top layer only.
  useEffect(() => {
    if (!open || !isTop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (!items.length) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, isTop, close]);

  const api: DialogApi = { close };
  const body = typeof children === "function" ? children(api) : children;
  const actions = typeof footer === "function" ? footer(api) : footer;
  const nested = !!parent;

  const layer = (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[var(--z-modal,70)] flex items-end justify-center p-3 sm:items-center sm:p-6">
          <motion.div
            aria-hidden
            className={cn(
              "absolute inset-0",
              nested ? "bg-black/25" : "bg-black/50 backdrop-blur-[2px]",
            )}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => closeOnBackdrop && isTop && close()}
          />
          <motion.div
            ref={panelRef}
            role={tone === "destructive" ? "alertdialog" : "dialog"}
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            inert={!isTop}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={
              reduce
                ? { opacity: isTop ? 1 : 0.6 }
                : isTop
                  ? { opacity: 1, y: 0, scale: 1, filter: "brightness(1)" }
                  : { opacity: 1, y: -18, scale: 0.93, filter: "brightness(0.82)" }
            }
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className={cn(
              "relative flex max-h-[calc(100dvh-1.5rem)] w-full origin-top flex-col overflow-hidden rounded-3xl border border-border bg-popover text-popover-foreground shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] outline-none",
              SIZES[size],
              className,
            )}
          >
            <div className="flex items-start gap-3.5 px-5 pt-5 pr-12 sm:px-6 sm:pt-6">
              {icon && (
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-2xl border",
                    tone === "destructive"
                      ? "border-destructive/25 bg-destructive/10 text-destructive"
                      : "border-border bg-muted text-foreground",
                  )}
                >
                  {icon}
                </span>
              )}
              <div className="min-w-0 pt-0.5">
                <h2 id={titleId} className="text-base leading-snug font-semibold tracking-tight sm:text-lg">
                  {title}
                </h2>
                {description && (
                  <p id={descId} className="mt-1 text-sm text-pretty text-muted-foreground">
                    {description}
                  </p>
                )}
              </div>
            </div>
            {showClose && (
              <button
                type="button"
                aria-label="Close"
                onClick={close}
                className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
            {body && <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-1 sm:px-6">{body}</div>}
            {actions && (
              <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border bg-muted/40 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                {actions}
              </div>
            )}
            {!actions && <div className="h-5 sm:h-6" />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return (
    <StackContext.Provider value={ctx}>
      {trigger !== null && (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-all outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]",
            triggerClassName,
          )}
        >
          {trigger}
        </button>
      )}
      {mounted && createPortal(layer, document.body)}
    </StackContext.Provider>
  );
}
