import { useEffect, useRef } from 'react';

/**
 * Re-runs `callback` when the browser tab becomes visible or regains focus,
 * keeping open dashboard/management pages synced with updates made elsewhere.
 */
export default function useAutoRefresh(callback, { enabled = true, minIntervalMs = 5000 } = {}) {
  const cbRef = useRef(callback);
  const lastRunRef = useRef(0);

  useEffect(() => {
    cbRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const trigger = () => {
      const now = Date.now();
      if (now - lastRunRef.current < minIntervalMs) return;
      lastRunRef.current = now;
      if (typeof cbRef.current === 'function') {
        cbRef.current();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        trigger();
      }
    };

    window.addEventListener('focus', trigger);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('focus', trigger);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, minIntervalMs]);
}
