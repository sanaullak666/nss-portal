import { useEffect, useRef } from 'react';
import api, { subscribeDataSync } from '../api/client';

const SHARED_POLL_INTERVAL_MS = 5000;
const PUBLIC_FOCUS_MIN_INTERVAL_MS = 8000;

const subscribers = new Set();
let authActive = false;
let lastKnownVersion = null;
let inFlightCheck = null;
let sharedTimerId = null;
let sharedListenersBound = false;
let unsubscribeBroadcast = null;

function isUserTypingInForm() {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!el) return false;
  const tag = (el.tagName || '').toUpperCase();
  const isField =
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(el.isContentEditable);
  if (!isField) return false;

  if (el.getAttribute && el.getAttribute('data-sync-allow') === 'true') {
    return false;
  }

  const parentForm = typeof el.closest === 'function' ? el.closest('form') : null;
  if (parentForm && parentForm.getAttribute('data-sync-search') !== 'true') {
    return true;
  }

  return Boolean(el.getAttribute && el.getAttribute('data-sync-form-field') === 'true');
}

function flushSubscriberIfReady(sub, { respectMinInterval = false } = {}) {
  if (!sub.pending) return;
  if (!sub.enabledRef.current) return;
  if (!sub.publicFocusOnly && isUserTypingInForm()) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

  const now = Date.now();
  if (respectMinInterval && now - sub.lastRunAt < sub.minIntervalMs) return;

  sub.pending = false;
  sub.lastRunAt = now;
  Promise.resolve()
    .then(() => sub.callbackRef.current?.())
    .catch(() => {});
}

function scheduleOrRunAllSubscribers({ includePublic = false } = {}) {
  for (const sub of subscribers) {
    if (sub.publicFocusOnly && !includePublic) continue;
    if (!sub.publicFocusOnly && !authActive) continue;
    sub.pending = true;
    flushSubscriberIfReady(sub, { respectMinInterval: sub.publicFocusOnly });
  }
}

async function checkServerVersion({ triggerPublicOnFocus = false } = {}) {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }

  if (triggerPublicOnFocus) {
    for (const sub of subscribers) {
      if (sub.publicFocusOnly) {
        sub.pending = true;
        flushSubscriberIfReady(sub, { respectMinInterval: true });
      }
    }
  }

  if (!authActive) {
    return;
  }

  const hasAuthSubscriber = Array.from(subscribers).some((s) => !s.publicFocusOnly);
  if (!hasAuthSubscriber) {
    return;
  }

  if (inFlightCheck) {
    return inFlightCheck;
  }

  inFlightCheck = api
    .get('/sync/version', { background: true })
    .then((res) => {
      const nextVersion = Number(res.data?.version);
      if (!Number.isFinite(nextVersion)) return;

      if (lastKnownVersion === null) {
        lastKnownVersion = nextVersion;
        return;
      }

      if (nextVersion !== lastKnownVersion) {
        lastKnownVersion = nextVersion;
        scheduleOrRunAllSubscribers({ includePublic: false });
      }
    })
    .catch(() => {
      // Never surface transient polling failures in UI
    })
    .finally(() => {
      inFlightCheck = null;
    });

  return inFlightCheck;
}

function handleVisibilityOrFocus() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }
  checkServerVersion({ triggerPublicOnFocus: true });
}

function handleFocusOut() {
  setTimeout(() => {
    if (isUserTypingInForm()) return;
    for (const sub of subscribers) {
      if (sub.pending) {
        flushSubscriberIfReady(sub, { respectMinInterval: false });
      }
    }
  }, 0);
}

function handleBroadcastOrLocalSync() {
  checkServerVersion({ triggerPublicOnFocus: true });
}

function ensureSharedLifecycle() {
  if (typeof window === 'undefined' || sharedListenersBound) return;
  sharedListenersBound = true;

  window.addEventListener('focus', handleVisibilityOrFocus);
  window.addEventListener('online', handleVisibilityOrFocus);
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  document.addEventListener('focusout', handleFocusOut);
  window.addEventListener('nss:local-sync', handleBroadcastOrLocalSync);
  unsubscribeBroadcast = subscribeDataSync(handleBroadcastOrLocalSync);

  sharedTimerId = window.setInterval(() => {
    if (document.visibilityState === 'visible' && authActive) {
      checkServerVersion({ triggerPublicOnFocus: false });
    }
  }, SHARED_POLL_INTERVAL_MS);
}

function teardownSharedLifecycleIfIdle() {
  if (subscribers.size > 0 || !sharedListenersBound) return;
  sharedListenersBound = false;

  if (sharedTimerId) {
    window.clearInterval(sharedTimerId);
    sharedTimerId = null;
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('focus', handleVisibilityOrFocus);
    window.removeEventListener('online', handleVisibilityOrFocus);
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    document.removeEventListener('focusout', handleFocusOut);
    window.removeEventListener('nss:local-sync', handleBroadcastOrLocalSync);
  }
  if (unsubscribeBroadcast) {
    unsubscribeBroadcast();
    unsubscribeBroadcast = null;
  }
}

export function setAutoRefreshAuthActive(active) {
  const next = Boolean(active);
  if (next === authActive) return;
  authActive = next;
  lastKnownVersion = null;
  if (next) {
    checkServerVersion({ triggerPublicOnFocus: false });
  }
}

/**
 * Shared live-sync hook:
 * - Polls GET /api/sync/version once every 5s across the entire visible app when logged in.
 * - Refreshes subscribed views ONLY when the server version changes (plus on focus/reconnect/BroadcastChannel).
 * - Defers updates while modals/forms are busy or while typing in a form, and applies right after.
 */
export default function useAutoRefresh(
  callback,
  { enabled = true, minIntervalMs = PUBLIC_FOCUS_MIN_INTERVAL_MS, publicFocusOnly = false } = {}
) {
  const callbackRef = useRef(callback);
  const enabledRef = useRef(Boolean(enabled));
  const subRef = useRef(null);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    enabledRef.current = Boolean(enabled);
    if (enabled && subRef.current && subRef.current.pending) {
      flushSubscriberIfReady(subRef.current, { respectMinInterval: false });
    }
  }, [enabled]);

  useEffect(() => {
    const sub = {
      callbackRef,
      enabledRef,
      pending: false,
      minIntervalMs,
      publicFocusOnly: Boolean(publicFocusOnly),
      lastRunAt: 0
    };
    subRef.current = sub;
    subscribers.add(sub);
    ensureSharedLifecycle();

    if (!sub.publicFocusOnly && authActive && lastKnownVersion === null) {
      checkServerVersion({ triggerPublicOnFocus: false });
    }

    return () => {
      subscribers.delete(sub);
      subRef.current = null;
      teardownSharedLifecycleIfIdle();
    };
  }, [minIntervalMs, publicFocusOnly]);
}
