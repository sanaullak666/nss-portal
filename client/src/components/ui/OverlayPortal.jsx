import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function useIsMobile(maxWidth = 767) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= maxWidth : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, [maxWidth]);

  return isMobile;
}

let activeLockCount = 0;
let previousOverflow = '';

function acquireScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeLockCount === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLockCount += 1;
}

function releaseScrollLock() {
  if (typeof document === 'undefined') return;
  activeLockCount = Math.max(0, activeLockCount - 1);
  if (activeLockCount === 0) {
    document.body.style.overflow = previousOverflow;
  }
}

export function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
}

/**
 * Shared body-portaled overlay wrapper with ref-counted scroll lock,
 * focus restoration, optional Escape handling, and focus trap support.
 */
export default function OverlayPortal({
  open = true,
  lockScroll = true,
  restoreFocus = true,
  onEscape = null,
  children
}) {
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    triggerRef.current = document.activeElement;
    if (lockScroll) acquireScrollLock();

    return () => {
      if (lockScroll) releaseScrollLock();
      if (restoreFocus && triggerRef.current && typeof triggerRef.current.focus === 'function') {
        requestAnimationFrame(() => {
          triggerRef.current?.focus?.({ preventScroll: true });
        });
      }
    };
  }, [open, lockScroll, restoreFocus]);

  useEffect(() => {
    if (!open || !onEscape) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onEscape(e);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onEscape]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
