import { useEffect, useRef } from 'react';
import { subscribeDataSync } from '../api/client';

/**
 * Keeps open pages synced silently in the background:
 * - Polls at `pollIntervalMs` while the tab is visible
 * - Refreshes on window focus / tab visibility regain
 * - Refreshes immediately when another tab in the same browser performs a mutation
 */
export default function useAutoRefresh(
  callback,
  { enabled = true, minIntervalMs = 5000, pollIntervalMs = 15000 } = {}
) {
  const cbRef = useRef(callback);
  const lastRunRef = useRef(0);
  const inFlightRef = useRef(false);

  useEffect(() => {
    cbRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const trigger = (forceMinGapMs = minIntervalMs) => {
      if (document.visibilityState === 'hidden') return;
      if (inFlightRef.current) return;
      const now = Date.now();
      if (now - lastRunRef.current < forceMinGapMs) return;
      lastRunRef.current = now;
      if (typeof cbRef.current === 'function') {
        inFlightRef.current = true;
        Promise.resolve(cbRef.current())
          .catch(() => {})
          .finally(() => {
            inFlightRef.current = false;
          });
      }
    };

    const onFocus = () => trigger(minIntervalMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        trigger(minIntervalMs);
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const unsubscribeSync = subscribeDataSync(() => trigger(Math.min(minIntervalMs, 1000)));
    const intervalId =
      pollIntervalMs > 0 ? setInterval(() => trigger(pollIntervalMs - 500), pollIntervalMs) : null;

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribeSync();
      if (intervalId) clearInterval(intervalId);
    };
  }, [enabled, minIntervalMs, pollIntervalMs]);
}
