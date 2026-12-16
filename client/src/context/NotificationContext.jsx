import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import useAutoRefresh from '../hooks/useAutoRefresh';
import { isPushSupported, urlBase64ToUint8Array } from '../utils/pwa';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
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

  const supported = isPushSupported();

  const syncExistingSubscription = useCallback(async (canSubscribe = false) => {
    if (!supported || !user) return false;
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub && canSubscribe && Notification.permission === 'granted') {
        const keyRes = await api.get('/notifications/vapid-public-key', { background: true });
        if (keyRes.data?.configured && keyRes.data?.publicKey) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey)
          });
        }
      }
      if (sub) {
        const json = sub.toJSON();
        await api.post('/notifications/subscribe', {
          endpoint: json.endpoint,
          keys: json.keys
        });
        setPushSubscribed(true);
        return true;
      }
      setPushSubscribed(false);
      return false;
    } catch {
      return false;
    }
  }, [supported, user]);

  const loadNotifications = useCallback(
    async ({ silent = false } = {}) => {
      if (!user) return;
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/notifications', { background: silent });
        setNotifications(res.data?.notifications || []);
        setUnreadCount(Number(res.data?.unreadCount || 0));
        setPushConfigured(Boolean(res.data?.pushConfigured));
      } catch {
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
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
      syncExistingSubscription(true);
    }
  }, [user, supported, loadNotifications, syncExistingSubscription]);

  useAutoRefresh(() => loadNotifications({ silent: true }), {
    enabled: Boolean(user),
    minIntervalMs: 8000,
    pollIntervalMs: 25000
  });

  const enablePushNotifications = useCallback(async () => {
    if (!supported) {
      return { ok: false, error: 'Push notifications are not supported on this browser.' };
    }
    setPushBusy(true);
    try {
      const keyRes = await api.get('/notifications/vapid-public-key');
      if (!keyRes.data?.configured || !keyRes.data?.publicKey) {
        return {
          ok: false,
          error: 'Push keys (VAPID) are not configured on the server yet.'
        };
      }

      const perm = await Notification.requestPermission();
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

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyRes.data.publicKey)
        });
      }

      const json = sub.toJSON();
      await api.post('/notifications/subscribe', {
        endpoint: json.endpoint,
        keys: json.keys
      });
      setPushSubscribed(true);
      setBannerDismissed(true);
      try {
        localStorage.setItem('nss_pu_push_banner_dismissed', '1');
      } catch {}
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err?.response?.data?.error || err?.message || 'Could not enable push notifications.'
      };
    } finally {
      setPushBusy(false);
    }
  }, [supported]);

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
    const res = await api.post('/notifications/test');
    await loadNotifications({ silent: true });
    return res.data;
  }, [loadNotifications]);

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

export function useNotifications() {
  return useContext(NotificationContext);
}
