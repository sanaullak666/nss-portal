import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import useAutoRefresh from '../hooks/useAutoRefresh';
import { isPushSupported, urlBase64ToUint8Array } from '../utils/pwa';

const NotificationContext = createContext(null);
const BANNER_DISMISS_KEY = 'nss_pu_push_banner_dismissed';
const MODAL_SNOOZE_KEY = 'nss_pu_push_modal_snoozed_at';
const BANNER_RESHOW_MS = 7 * 24 * 60 * 60 * 1000;
const MODAL_SNOOZE_MS = 24 * 60 * 60 * 1000;

function readBannerDismissedAt() {
  try {
    const raw = localStorage.getItem(BANNER_DISMISS_KEY);
    if (!raw) return null;
    if (raw === '1') return 0; // Legacy permanent flag: eligible to re-show
    const ts = Number(raw);
    return Number.isFinite(ts) && ts > 0 ? ts : 0;
  } catch {
    return null;
  }
}

function isDismissStillActive(dismissedAt, windowMs = BANNER_RESHOW_MS) {
  if (!dismissedAt) return false;
  return Date.now() - dismissedAt < windowMs;
}

function readTimestampKey(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const ts = Number(raw);
    return Number.isFinite(ts) && ts > 0 ? ts : null;
  } catch {
    return null;
  }
}

function arraysEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [serverHasSubscription, setServerHasSubscription] = useState(null);
  const [telegramConfigured, setTelegramConfigured] = useState(false);
  const [telegramBotUsername, setTelegramBotUsername] = useState(null);
  const [telegramLinked, setTelegramLinked] = useState(false);
  const [telegramUsername, setTelegramUsername] = useState(null);
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [pushCheckReady, setPushCheckReady] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [bannerDismissedAt, setBannerDismissedAt] = useState(() => readBannerDismissedAt());
  const [modalSnoozedAt, setModalSnoozedAt] = useState(() => readTimestampKey(MODAL_SNOOZE_KEY));

  const cachedVapidKeyRef = useRef(null);
  const lastSeenMaxIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const supported = isPushSupported();

  const prefetchVapidPublicKey = useCallback(async () => {
    if (!supported || !user) return null;
    try {
      const keyRes = await api.get('/notifications/vapid-public-key', { background: true });
      const configured = Boolean(keyRes.data?.configured && keyRes.data?.publicKey);
      setPushConfigured(configured);
      if (configured) {
        cachedVapidKeyRef.current = keyRes.data.publicKey;
        return keyRes.data.publicKey;
      }
      cachedVapidKeyRef.current = null;
      return null;
    } catch {
      return cachedVapidKeyRef.current;
    }
  }, [supported, user]);

  const ensureValidPushSubscription = useCallback(
    async ({ forceResubscribe = false, requestPermission = false } = {}) => {
      if (!supported || !user) {
        return { ok: false, error: 'Push notifications are not supported on this browser.' };
      }

      // IMPORTANT (iOS 16.4+): Trigger Notification.requestPermission() synchronously inside the user
      // click handler BEFORE any await so the user-activation gesture is never lost.
      let perm = Notification.permission;
      let permissionPromise = null;
      if (requestPermission && perm !== 'granted') {
        permissionPromise = Promise.resolve(Notification.requestPermission());
      }

      if (permissionPromise) {
        perm = await permissionPromise;
      }
      setPermission(perm);

      if (perm !== 'granted') {
        return {
          ok: false,
          error:
            perm === 'denied'
              ? 'Notification permission was blocked. Enable notifications in your browser/app settings (on iOS: Settings > Notifications > NSS PU).'
              : 'Notification permission prompt was dismissed.'
        };
      }

      let publicKey = cachedVapidKeyRef.current;
      if (!publicKey) {
        const keyRes = await api.get('/notifications/vapid-public-key', { background: !requestPermission });
        if (!keyRes.data?.configured || !keyRes.data?.publicKey) {
          setPushConfigured(false);
          return { ok: false, error: 'Push keys (VAPID) are not configured on the server yet.' };
        }
        publicKey = keyRes.data.publicKey;
        cachedVapidKeyRef.current = publicKey;
        setPushConfigured(true);
      }

      const expectedKeyBytes = urlBase64ToUint8Array(publicKey);
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();

      if (sub) {
        const currentKeyBuffer = sub.options?.applicationServerKey;
        const currentKeyBytes = currentKeyBuffer ? new Uint8Array(currentKeyBuffer) : null;
        if (forceResubscribe || (currentKeyBytes && !arraysEqual(currentKeyBytes, expectedKeyBytes))) {
          await sub.unsubscribe().catch(() => {});
          sub = null;
        }
      }

      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expectedKeyBytes
        });
      }

      const json = sub.toJSON();
      await api.post('/notifications/subscribe', {
        endpoint: json.endpoint,
        keys: json.keys
      });
      setPushSubscribed(true);
      setServerHasSubscription(true);
      return { ok: true };
    },
    [supported, user]
  );

  const loadNotifications = useCallback(
    async ({ silent = false } = {}) => {
      if (!user) return;
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/notifications', { background: silent });
        const list = res.data?.notifications || [];
        const maxId = list.reduce((m, item) => Math.max(m, Number(item.id || 0)), 0);

        if (hasLoadedOnceRef.current && silent && maxId > lastSeenNotifId(lastSeenMaxIdRef.current)) {
          const freshUnread = list.filter(
            (n) => !n.is_read && Number(n.id || 0) > lastSeenMaxIdRef.current
          );
          for (const item of freshUnread.slice(0, 3).reverse()) {
            toast?.info?.(item.body, item.title);
          }
        }
        if (maxId > lastSeenMaxIdRef.current) {
          lastSeenMaxIdRef.current = maxId;
        }
        hasLoadedOnceRef.current = true;

        const nextHasSub =
          typeof res.data?.serverHasSubscription === 'boolean'
            ? res.data.serverHasSubscription
            : null;
        setNotifications(list);
        setUnreadCount(Number(res.data?.unreadCount || 0));
        setPushConfigured(Boolean(res.data?.pushConfigured));
        setServerHasSubscription(nextHasSub);
        setTelegramConfigured(Boolean(res.data?.telegramConfigured));
        setTelegramBotUsername(res.data?.telegramBotUsername || null);
        setTelegramLinked(Boolean(res.data?.telegramLinked));
        setTelegramUsername(res.data?.telegramUsername || null);

        if (
          res.data?.pushConfigured &&
          nextHasSub === false &&
          supported &&
          Notification.permission === 'granted'
        ) {
          ensureValidPushSubscription().catch(() => {});
        }
      } catch {
      } finally {
        setPushCheckReady(true);
        if (!silent) setLoading(false);
      }
    },
    [user, supported, toast, ensureValidPushSubscription]
  );

  useEffect(() => {
    lastSeenMaxIdRef.current = 0;
    hasLoadedOnceRef.current = false;

    if (!user) {
      cachedVapidKeyRef.current = null;
      setNotifications([]);
      setUnreadCount(0);
      setPushSubscribed(false);
      setServerHasSubscription(null);
      setTelegramConfigured(false);
      setTelegramBotUsername(null);
      setTelegramLinked(false);
      setTelegramUsername(null);
      setPushCheckReady(false);
      return;
    }

    setPushCheckReady(false);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }

    prefetchVapidPublicKey();
    loadNotifications();
    if (supported && Notification.permission === 'granted') {
      ensureValidPushSubscription().catch(() => {});
    }
  }, [user, supported, prefetchVapidPublicKey, loadNotifications, ensureValidPushSubscription]);

  // Clear expired banner dismissal (7 days) when permission is still 'default' and server lacks a subscription
  useEffect(() => {
    if (
      bannerDismissedAt !== null &&
      !isDismissStillActive(bannerDismissedAt) &&
      permission === 'default' &&
      serverHasSubscription === false
    ) {
      setBannerDismissedAt(null);
      try {
        localStorage.removeItem(BANNER_DISMISS_KEY);
      } catch {}
    }
  }, [bannerDismissedAt, permission, serverHasSubscription]);

  useAutoRefresh(() => loadNotifications({ silent: true }), {
    enabled: Boolean(user),
    minIntervalMs: 8000,
    pollIntervalMs: 25000
  });

  const enablePushNotifications = useCallback(() => {
    setPushBusy(true);
    return ensureValidPushSubscription({ requestPermission: true })
      .then((res) => {
        if (res.ok) {
          const now = Date.now();
          setBannerDismissedAt(now);
          try {
            localStorage.setItem(BANNER_DISMISS_KEY, String(now));
          } catch {}
        }
        return res;
      })
      .catch((err) => ({
        ok: false,
        error: err?.response?.data?.error || err?.message || 'Could not enable push notifications.'
      }))
      .finally(() => {
        setPushBusy(false);
      });
  }, [ensureValidPushSubscription]);

  const disablePushNotifications = useCallback(async () => {
    if (!supported) return;
    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api.post('/notifications/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
      setPushSubscribed(false);
      setServerHasSubscription(false);
    } finally {
      setPushBusy(false);
    }
  }, [supported]);

  const sendTestPush = useCallback(async () => {
    if (supported && Notification.permission === 'granted') {
      await ensureValidPushSubscription().catch(() => {});
    }
    const res = await api.post('/notifications/test');
    await loadNotifications({ silent: true });
    return res.data;
  }, [supported, ensureValidPushSubscription, loadNotifications]);

  const markAsRead = useCallback(async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      const res = await api.patch(`/notifications/${id}/read`);
      if (typeof res.data?.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      }
    } catch {}
  }, []);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await api.post('/notifications/read-all');
    } catch {}
  }, []);

  const dismissBanner = useCallback(() => {
    const now = Date.now();
    setBannerDismissedAt(now);
    try {
      localStorage.setItem(BANNER_DISMISS_KEY, String(now));
    } catch {}
  }, []);

  const dismissPromptModal = useCallback(() => {
    const now = Date.now();
    setModalSnoozedAt(now);
    try {
      localStorage.setItem(MODAL_SNOOZE_KEY, String(now));
    } catch {}
  }, []);

  const connectTelegram = useCallback(async () => {
    setTelegramBusy(true);
    try {
      const res = await api.get('/notifications/telegram/link');
      if (!res.data?.configured || !res.data?.deepLink) {
        return { ok: false, error: 'Telegram alerts are not configured on the server yet.' };
      }
      const deepLink = res.data.deepLink;
      if (typeof window !== 'undefined') {
        window.open(deepLink, '_blank', 'noopener,noreferrer');
      }
      return { ok: true, deepLink, botUsername: res.data.botUsername };
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || 'Could not generate Telegram connection link.'
      };
    } finally {
      setTelegramBusy(false);
    }
  }, []);

  const disconnectTelegram = useCallback(async () => {
    setTelegramBusy(true);
    try {
      await api.post('/notifications/telegram/unlink');
      setTelegramLinked(false);
      setTelegramUsername(null);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || 'Failed to disconnect Telegram.'
      };
    } finally {
      setTelegramBusy(false);
    }
  }, []);

  const bannerSuppressed = isDismissStillActive(bannerDismissedAt, BANNER_RESHOW_MS);
  const modalSnoozed = isDismissStillActive(modalSnoozedAt, MODAL_SNOOZE_MS);
  const showEnableBanner = Boolean(
    user &&
      supported &&
      pushConfigured &&
      !pushSubscribed &&
      permission !== 'denied' &&
      !bannerSuppressed
  );
  const showEnablePromptModal = Boolean(
    user &&
      pushCheckReady &&
      supported &&
      pushConfigured &&
      !pushSubscribed &&
      serverHasSubscription === false &&
      permission === 'default' &&
      !modalSnoozed
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        pushSupported: supported,
        pushConfigured,
        pushSubscribed,
        serverHasSubscription,
        telegramConfigured,
        telegramBotUsername,
        telegramLinked,
        telegramUsername,
        telegramBusy,
        pushCheckReady,
        pushBusy,
        permission,
        showEnableBanner,
        showEnablePromptModal,
        bannerSuppressed,
        loadNotifications,
        enablePushNotifications,
        disablePushNotifications,
        connectTelegram,
        disconnectTelegram,
        sendTestPush,
        markAsRead,
        markAllAsRead,
        dismissBanner,
        dismissPromptModal
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

function lastSeenNotifId(val) {
  return Number(val || 0);
}

export function useNotifications() {
  return useContext(NotificationContext);
}
