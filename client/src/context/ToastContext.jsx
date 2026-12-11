import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ToastContainer from '../components/ui/ToastContainer';

const ToastContext = createContext(null);

const DEFAULT_DURATIONS = {
  success: 3500,
  info: 3500,
  warning: 4500,
  error: 5000
};

const EXIT_ANIMATION_MS = 280;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const toastsRef = useRef([]);
  const autoTimersRef = useRef(new Map());
  const exitTimersRef = useRef(new Map());
  const seqRef = useRef(0);

  useEffect(() => {
    return () => {
      autoTimersRef.current.forEach((t) => clearTimeout(t));
      exitTimersRef.current.forEach((t) => clearTimeout(t));
      autoTimersRef.current.clear();
      exitTimersRef.current.clear();
    };
  }, []);

  const removeToast = useCallback((id) => {
    const exitTimer = exitTimersRef.current.get(id);
    if (exitTimer) {
      clearTimeout(exitTimer);
      exitTimersRef.current.delete(id);
    }
    const next = toastsRef.current.filter((item) => item.id !== id);
    toastsRef.current = next;
    setToasts(next);
  }, []);

  const dismissToast = useCallback(
    (id) => {
      const autoTimer = autoTimersRef.current.get(id);
      if (autoTimer) {
        clearTimeout(autoTimer);
        autoTimersRef.current.delete(id);
      }

      if (exitTimersRef.current.has(id)) return;

      const exists = toastsRef.current.some((item) => item.id === id);
      if (!exists) return;

      const next = toastsRef.current.map((item) =>
        item.id === id ? { ...item, closing: true } : item
      );
      toastsRef.current = next;
      setToasts(next);

      const exitTimer = setTimeout(() => removeToast(id), EXIT_ANIMATION_MS);
      exitTimersRef.current.set(id, exitTimer);
    },
    [removeToast]
  );

  const scheduleAutoDismiss = useCallback(
    (id, timeoutMs) => {
      const existingTimer = autoTimersRef.current.get(id);
      if (existingTimer) clearTimeout(existingTimer);
      if (timeoutMs > 0) {
        const timer = setTimeout(() => dismissToast(id), timeoutMs);
        autoTimersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  const pushToast = useCallback(
    ({ variant = 'info', title = '', message = '', duration = null }) => {
      const cleanMessage = String(message || '').trim();
      const cleanTitle = String(title || '').trim();
      if (!cleanMessage && !cleanTitle) return null;

      const timeoutMs = duration ?? DEFAULT_DURATIONS[variant] ?? 4000;

      const duplicate = toastsRef.current.find(
        (item) =>
          !item.closing &&
          item.variant === variant &&
          item.title === cleanTitle &&
          item.message === cleanMessage
      );

      if (duplicate) {
        scheduleAutoDismiss(duplicate.id, timeoutMs);
        return duplicate.id;
      }

      seqRef.current += 1;
      const id = `toast-${Date.now()}-${seqRef.current}`;
      const newToast = {
        id,
        variant,
        title: cleanTitle,
        message: cleanMessage,
        duration: timeoutMs,
        closing: false
      };

      const trimmed = [...toastsRef.current, newToast].slice(-4);
      toastsRef.current = trimmed;
      setToasts(trimmed);

      scheduleAutoDismiss(id, timeoutMs);
      return id;
    },
    [scheduleAutoDismiss]
  );

  const api = useMemo(
    () => ({
      show: pushToast,
      dismiss: dismissToast,
      success: (message, title = 'Success') => pushToast({ variant: 'success', title, message }),
      error: (message, title = 'Action Failed') => pushToast({ variant: 'error', title, message }),
      warning: (message, title = 'Attention Needed') =>
        pushToast({ variant: 'warning', title, message }),
      info: (message, title = 'Notice') => pushToast({ variant: 'info', title, message })
    }),
    [pushToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (ctx) return ctx;
  return {
    show: () => null,
    dismiss: () => {},
    success: () => null,
    error: () => null,
    warning: () => null,
    info: () => null
  };
}
