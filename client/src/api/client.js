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

export async function fetchCsrfToken(forceRefresh = false) {
  if (csrfTokenCache && !forceRefresh) {
    return csrfTokenCache;
  }
  if (csrfPromise && !forceRefresh) {
    return csrfPromise;
  }
  csrfPromise = axios
    .get('/api/csrf-token', { withCredentials: true })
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

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const token = await fetchCsrfToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = token;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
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
      const freshToken = await fetchCsrfToken(true);
      if (freshToken) {
        originalRequest.headers['X-CSRF-Token'] = freshToken;
        return api(originalRequest);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
