import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    Accept: 'application/json'
  }
});

let csrfTokenCache = null;
let csrfPromise = null;

function setHeaderValue(headers, name, value) {
  if (!headers) return;
  if (typeof headers.set === 'function') {
    headers.set(name, value);
  } else {
    headers[name] = value;
  }
}

export async function fetchCsrfToken(forceRefresh = false) {
  if (csrfTokenCache && !forceRefresh) {
    return csrfTokenCache;
  }
  if (csrfPromise && !forceRefresh) {
    return csrfPromise;
  }
  csrfPromise = axios
    .get('/api/csrf-token', {
      withCredentials: true,
      headers: { 'Cache-Control': 'no-cache' }
    })
    .then((res) => {
      csrfTokenCache = res.data?.csrfToken || null;
      return csrfTokenCache;
    })
    .finally(() => {
      csrfPromise = null;
    });
  return csrfPromise;
}

export function clearCsrfTokenCache() {
  csrfTokenCache = null;
}

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const SYNC_CHANNEL_NAME = 'nss-portal-sync';
let syncChannel = null;

function getSyncChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch (e) {
      return null;
    }
  }
  return syncChannel;
}

export function broadcastDataSync() {
  const ch = getSyncChannel();
  if (ch) {
    try {
      ch.postMessage({ type: 'sync', ts: Date.now() });
    } catch (e) {}
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('nss:local-sync'));
    } catch (e) {}
  }
}

export function subscribeDataSync(handler) {
  const ch = getSyncChannel();
  if (!ch) return () => {};
  const onMessage = (event) => {
    if (event?.data?.type === 'sync') {
      handler();
    }
  };
  ch.addEventListener('message', onMessage);
  return () => ch.removeEventListener('message', onMessage);
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (config.background && method === 'get') {
    config.headers = config.headers || {};
    setHeaderValue(config.headers, 'X-Background-Sync', '1');
  }
  if (MUTATING_METHODS.has(method)) {
    const token = await fetchCsrfToken();
    if (token) {
      config.headers = config.headers || {};
      setHeaderValue(config.headers, 'X-CSRF-Token', token);
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || 'get').toLowerCase();
    if (MUTATING_METHODS.has(method)) {
      broadcastDataSync();
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (
      error.response?.status === 403 &&
      originalRequest &&
      !originalRequest._csrfRetried &&
      MUTATING_METHODS.has((originalRequest.method || '').toLowerCase()) &&
      String(error.response?.data?.error || '').toLowerCase().includes('csrf')
    ) {
      originalRequest._csrfRetried = true;
      clearCsrfTokenCache();
      const freshToken = await fetchCsrfToken(true);
      if (freshToken) {
        originalRequest.headers = originalRequest.headers || {};
        setHeaderValue(originalRequest.headers, 'X-CSRF-Token', freshToken);
        return api(originalRequest);
      }
    }

    const reqUrl = String(originalRequest?.url || '');
    const status = error.response?.status;
    const msg = String(error.response?.data?.error || '').toLowerCase();
    if (
      typeof window !== 'undefined' &&
      !reqUrl.includes('/auth/login') &&
      !reqUrl.includes('/auth/verify-login-otp') &&
      !reqUrl.includes('/auth/me') &&
      (status === 401 || (status === 403 && msg.includes('inactive')))
    ) {
      clearCsrfTokenCache();
      window.dispatchEvent(new CustomEvent('auth:invalidated'));
    }

    return Promise.reject(error);
  }
);

export default api;
