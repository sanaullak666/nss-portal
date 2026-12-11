import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import ToastContainer from '../components/ui/ToastContainer';

const ToastContext = createContext(null);

const DEFAULT_DURATIONS = {
  success: 4500,
  info: 4500,
  warning: 6500,
  error: 8000
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ variant = 'info', title = '', message = '', duration = null }) => {
      const cleanMessage = String(message || '').trim();
      const cleanTitle = String(title || '').trim();
      if (!cleanMessage && !cleanTitle) return null;

      let addedId = null;
      setToasts((prev) => {
        const duplicate = prev.find(
          (item) =>
            item.variant === variant &&
            item.title === cleanTitle &&
            item.message === cleanMessage
        );
        if (duplicate) {
          addedId = duplicate.id;
          return prev;
        }
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        addedId = id;
        const next = [...prev, { id, variant, title: cleanTitle, message: cleanMessage }];
        return next.slice(-4);
      });

      const timeoutMs = duration ?? DEFAULT_DURATIONS[variant] ?? 5000;
      if (addedId && timeoutMs > 0) {
        const existingTimer = timersRef.current.get(addedId);
        if (existingTimer) clearTimeout(existingTimer);
        const timer = setTimeout(() => dismissToast(addedId), timeoutMs);
        timersRef.current.set(addedId, timer);
      }

      return addedId;
    },
    [dismissToast]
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
