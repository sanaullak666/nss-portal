import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Viewport-aware portaled popover that flips above/below the anchor
 * and shifts horizontally so options are never clipped by scroll containers or screen edges.
 */
export default function GlassPopover({
  open = false,
  anchorRef,
  onClose,
  minWidth = 180,
  maxWidth = 360,
  align = 'left',
  preferredMaxHeight = 280,
  role = 'listbox',
  ariaLabelledBy = null,
  className = '',
  children
}) {
  const popoverRef = useRef(null);
  const [coords, setCoords] = useState({
    top: -9999,
    left: -9999,
    minW: minWidth,
    maxW: maxWidth,
    maxH: preferredMaxHeight,
    placement: 'bottom'
  });

  const updatePosition = useCallback(() => {
    const anchor = anchorRef?.current;
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 6;

    const availBelow = Math.max(120, vh - rect.bottom - margin - gap);
    const availAbove = Math.max(120, rect.top - margin - gap);
    const flipUp = availBelow < 210 && availAbove > availBelow;
    const placement = flipUp ? 'top' : 'bottom';
    const maxH = Math.min(preferredMaxHeight, flipUp ? availAbove : availBelow);

    const targetMinW = Math.min(Math.max(rect.width, minWidth), vw - margin * 2);
    const targetMaxW = Math.min(Math.max(targetMinW, maxWidth), vw - margin * 2);
    const popWidth = popoverRef.current
      ? Math.min(Math.max(popoverRef.current.offsetWidth || targetMinW, targetMinW), targetMaxW)
      : targetMinW;

    let left = align === 'right' ? rect.right - popWidth : rect.left;
    left = Math.max(margin, Math.min(left, vw - popWidth - margin));

    const popHeight = popoverRef.current
      ? Math.min(popoverRef.current.offsetHeight || maxH, maxH)
      : maxH;

    const top =
      placement === 'top'
        ? Math.max(margin, rect.top - gap - popHeight)
        : Math.min(vh - margin - Math.min(popHeight, 120), rect.bottom + gap);

    setCoords({
      top,
      left,
      minW: targetMinW,
      maxW: targetMaxW,
      maxH,
      placement
    });
  }, [anchorRef, minWidth, maxWidth, align, preferredMaxHeight]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [open, updatePosition, children]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (anchorRef?.current?.contains(e.target)) return;
      if (popoverRef.current?.contains(e.target)) return;
      onClose?.();
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        onClose?.();
      }
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={popoverRef}
      role={role}
      aria-labelledby={ariaLabelledBy || undefined}
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        minWidth: `${coords.minW}px`,
        maxWidth: `${coords.maxW}px`,
        maxHeight: `${coords.maxH}px`,
        zIndex: 'var(--z-popover)'
      }}
      className={`nss-popover-drop nss-glass-popover rounded-2xl overflow-hidden flex flex-col ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}
