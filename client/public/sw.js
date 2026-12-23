const CACHE_PREFIX = 'nss-pu-static-';
const CACHE_NAME = `${CACHE_PREFIX}v6`;
const OFFLINE_URL = '/offline.html';
const MAX_NOTIFICATION_AGE_MS = 48 * 60 * 60 * 1000;

async function closeExpiredSwNotifications() {
  if (!self.registration || typeof self.registration.getNotifications !== 'function') return;
  try {
    const list = await self.registration.getNotifications();
    const cutoff = Date.now() - MAX_NOTIFICATION_AGE_MS;
    for (const notif of list) {
      const ts = Number(notif?.data?.createdAt || notif?.timestamp || 0);
      if (ts > 0 && ts < cutoff) {
        notif.close();
      }
    }
  } catch (e) {}
}

const PRECACHE_ASSETS = [
  OFFLINE_URL,
  '/pwa-icons/nss-pu-192.png',
  '/pwa-icons/nss-pu-512.png',
  '/images/nsslogo.jpg',
  '/images/pondilogo.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) ||
                key.startsWith('pu-nss-')
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => closeExpiredSwNotifications())
      .then(() => self.clients.claim())
  );
});

function isSafeStaticAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/pwa-icons/') ||
    pathname.startsWith('/images/') ||
    pathname === '/favicon.ico' ||
    pathname === OFFLINE_URL
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache API, auth, session, OTP, uploads, or manifest
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname.endsWith('.webmanifest')
  ) {
    return;
  }

  // Page navigations always hit network first; offline notice shown only if network fails
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  if (isSafeStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              const contentType = response?.headers?.get('content-type') || '';
              if (
                response &&
                response.ok &&
                response.type === 'basic' &&
                !contentType.includes('text/html')
              ) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'NSS PU Portal', body: event.data ? event.data.text() : '' };
  }

  const createdAt = Number(data.timestamp || Date.now());
  const title = data.title || 'NSS PU Notification';
  const options = {
    body: data.body || 'You have a new update in Pondicherry University NSS Portal.',
    icon: data.icon || '/pwa-icons/nss-pu-192.png',
    badge: data.badge || '/pwa-icons/nss-pu-192.png',
    tag: data.tag || `nss-pu-${Date.now()}`,
    timestamp: createdAt,
    renotify: true,
    data: {
      url: data.url || '/',
      createdAt
    }
  };

  event.waitUntil(
    closeExpiredSwNotifications().then(() => self.registration.showNotification(title, options))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.notification?.data?.url || '/';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if (typeof client.navigate === 'function') {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

function swUrlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

self.addEventListener('pushsubscriptionchange', (event) => {
  const syncSubscription = async () => {
    try {
      let applicationServerKey = event.oldSubscription?.options?.applicationServerKey || null;
      if (!applicationServerKey) {
        const keyResp = await fetch('/api/notifications/vapid-public-key', {
          method: 'GET',
          credentials: 'include'
        });
        if (!keyResp.ok) return;
        const keyData = await keyResp.json();
        if (!keyData?.configured || !keyData?.publicKey) return;
        applicationServerKey = swUrlBase64ToUint8Array(keyData.publicKey);
      }

      const newSub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey
      });
      const subJson = newSub.toJSON();
      if (!subJson?.endpoint || !subJson?.keys) return;

      const csrfResp = await fetch('/api/csrf-token', {
        method: 'GET',
        credentials: 'include'
      });
      if (!csrfResp.ok) return;
      const csrfData = await csrfResp.json();
      const csrfToken = csrfData?.csrfToken || '';

      await fetch('/api/notifications/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken
        },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys
        })
      });
    } catch (err) {
      console.error('[SW pushsubscriptionchange]', err);
    }
  };

  event.waitUntil(syncSubscription());
});
