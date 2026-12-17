import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import useAutoRefresh from '../hooks/useAutoRefresh';
import { isPushSupported, urlBase64ToUint8Array } from '../utils/pwa';

const NotificationContext = createContext(null);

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
  const [pushBusy, setPushBusy] = useState(false);
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return localStorage.getItem('nss_pu_push_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const lastSeenMaxIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const supported = isPushSupported();

  const ensureValidPushSubscription = useCallback(
    async ({ forceResubscribe = false, requestPermission = false } = {}) => {
      if (!supported || !user) return { ok: false, error: 'Push notifications are not supported on this browser.' };

      const keyRes = await api.get('/notifications/vapid-public-key', { background: !requestPermission });
      if (!keyRes.data?.configured || !keyRes.data?.publicKey) {
        return { ok: false, error: 'Push keys (VAPID) are not configured on the server yet.' };
      }

      let perm = Notification.permission;
      if (requestPermission && perm !== 'granted') {
        perm = await Notification.requestPermission();
      }
      setPermission(perm);

      if (perm !== 'granted') {
        return {
          ok: false,
          error:
            perm === 'denied'
              ? 'Notification permission was blocked. Enable notifications in your browser/app settings.'
              : 'Notification permission prompt was dismissed.'
        };
      }

      const expectedKeyBytes = urlBase64ToUint8Array(keyRes.data.publicKey);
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

        setNotifications(list);
        setUnreadCount(Number(res.data?.unreadCount || 0));
        setPushConfigured(Boolean(res.data?.pushConfigured));

        if (res.data?.pushConfigured && res.data?.serverHasSubscription === false && supported && Notification.permission === 'granted') {
          ensureValidPushSubscription().catch(() => {});
        }
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, supported, toast, ensureValidPushSubscription]
  );

  useEffect(() => {
    lastSeenMaxIdRef.current = 0;
    hasLoadedOnceRef.current = false;

    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setPushSubscribed(false);
      return;
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }

    loadNotifications();
    if (supported && Notification.permission === 'granted') {
      ensureValidPushSubscription().catch(() => {});
    }
  }, [user, supported, loadNotifications, ensureValidPushSubscription]);

  useAutoRefresh(() => loadNotifications({ silent: true }), {
    enabled: Boolean(user),
    minIntervalMs: 8000,
    pollIntervalMs: 25000
  });

  const enablePushNotifications = useCallback(async () => {
    setPushBusy(true);
    try {
      const res = await ensureValidPushSubscription({ requestPermission: true });
      if (res.ok) {
        setBannerDismissed(true);
        try {
          localStorage.setItem('nss_pu_push_banner_dismissed', '1');
        } catch {}
      }
      return res;
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || err?.message || 'Could not enable push notifications.'
      };
    } finally {
      setPushBusy(false);
    }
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
    setBannerDismissed(true);
    try {
      localStorage.setItem('nss_pu_push_banner_dismissed', '1');
    } catch {}
  }, []);

  const showEnableBanner = Boolean(
    user &&
      supported &&
      pushConfigured &&
      !pushSubscribed &&
      permission !== 'denied' &&
      !bannerDismissed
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
        pushBusy,
        permission,
        showEnableBanner,
        loadNotifications,
        enablePushNotifications,
        disablePushNotifications,
        sendTestPush,
        markAsRead,
        markAllAsRead,
        dismissBanner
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
