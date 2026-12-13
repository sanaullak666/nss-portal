export const PWA_APPS = {
  volunteer: {
    key: 'volunteer',
    role: 'volunteer',
    appName: 'PU NSS Volunteer',
    shortName: 'NSS Volunteer',
    tagline: 'Attendance, Events, QR Check-In, OD & Certificates',
    scope: '/volunteer/',
    manifest: '/volunteer/manifest.webmanifest',
    sw: '/volunteer/sw.js',
    icon: '/pwa-icons/volunteer-192.png',
    iconLarge: '/pwa-icons/volunteer-512.png',
    themeColor: '#1D4ED8',
    bgClass: 'bg-[#1D4ED8]',
    bgHoverClass: 'hover:bg-[#1E40AF]',
    brandPanelClass: 'bg-[#0F1F5C]',
    badgeClass: 'bg-blue-50 text-[#1D4ED8] border-blue-200',
    loginPath: '/volunteer/login',
    forgotPath: '/volunteer/forgot-password',
    homePath: '/volunteer/dashboard',
    supportsOtp: false
  },
  coordinator: {
    key: 'coordinator',
    role: 'coordinator',
    roleLabel: 'Unit Leader',
    appName: 'PU NSS Unit Leader',
    shortName: 'NSS Leader',
    tagline: 'Unit Management, Live Attendance & Unit Analytics',
    scope: '/coordinator/',
    manifest: '/coordinator/manifest.webmanifest',
    sw: '/coordinator/sw.js',
    icon: '/pwa-icons/coordinator-192.png',
    iconLarge: '/pwa-icons/coordinator-512.png',
    themeColor: '#15803D',
    bgClass: 'bg-[#15803D]',
    bgHoverClass: 'hover:bg-[#166534]',
    brandPanelClass: 'bg-[#064E3B]',
    badgeClass: 'bg-emerald-50 text-[#15803D] border-emerald-200',
    loginPath: '/coordinator/login',
    forgotPath: '/coordinator/forgot-password',
    homePath: '/coordinator/dashboard',
    supportsOtp: true
  },
  admin: {
    key: 'admin',
    role: 'admin',
    appName: 'PU NSS Admin',
    shortName: 'NSS Admin',
    tagline: 'All-Unit Administration, OD Review, Reports & Audit Console',
    scope: '/admin/',
    manifest: '/admin/manifest.webmanifest',
    sw: '/admin/sw.js',
    icon: '/pwa-icons/admin-192.png',
    iconLarge: '/pwa-icons/admin-512.png',
    themeColor: '#091442',
    bgClass: 'bg-[#991B1B]',
    bgHoverClass: 'hover:bg-[#B91C1C]',
    brandPanelClass: 'bg-[#091442]',
    badgeClass: 'bg-red-50 text-[#991B1B] border-red-200',
    loginPath: '/admin/pu-secret-login',
    forgotPath: '/admin/forgot-password',
    homePath: '/admin/dashboard',
    supportsOtp: true
  }
};

export function getPwaKeyFromPath(pathname = '') {
  if (pathname === '/volunteer' || pathname.startsWith('/volunteer/')) return 'volunteer';
  if (pathname === '/coordinator' || pathname.startsWith('/coordinator/')) return 'coordinator';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  return null;
}

export function getPwaConfig(keyOrRole) {
  return PWA_APPS[keyOrRole] || null;
}

function upsertHeadElement(selector, createFn) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = createFn();
    document.head.appendChild(el);
  }
  return el;
}

export function syncHeadForPwa(pwaKey) {
  const cfg = getPwaConfig(pwaKey);
  const existingManifest = document.head.querySelector('link[rel="manifest"]');

  if (!cfg) {
    if (existingManifest) existingManifest.remove();
    const themeMeta = document.head.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', '#0f1f5c');
    const iconEl = document.head.querySelector('link[rel="icon"]');
    if (iconEl) iconEl.setAttribute('href', '/images/nsslogo.jpg');
    document.title = 'Pondicherry University - NSS Volunteer Management System';
    return;
  }

  const manifestEl = upsertHeadElement('link[rel="manifest"]', () => {
    const l = document.createElement('link');
    l.setAttribute('rel', 'manifest');
    return l;
  });
  manifestEl.setAttribute('href', cfg.manifest);

  const themeMeta = upsertHeadElement('meta[name="theme-color"]', () => {
    const m = document.createElement('meta');
    m.setAttribute('name', 'theme-color');
    return m;
  });
  themeMeta.setAttribute('content', cfg.themeColor);

  const appleTitle = upsertHeadElement('meta[name="apple-mobile-web-app-title"]', () => {
    const m = document.createElement('meta');
    m.setAttribute('name', 'apple-mobile-web-app-title');
    return m;
  });
  appleTitle.setAttribute('content', cfg.appName);

  const appleIcon = upsertHeadElement('link[rel="apple-touch-icon"]', () => {
    const l = document.createElement('link');
    l.setAttribute('rel', 'apple-touch-icon');
    return l;
  });
  appleIcon.setAttribute('href', cfg.icon);

  const iconEl = upsertHeadElement('link[rel="icon"]', () => {
    const l = document.createElement('link');
    l.setAttribute('rel', 'icon');
    l.setAttribute('type', 'image/png');
    return l;
  });
  iconEl.setAttribute('type', 'image/png');
  iconEl.setAttribute('href', cfg.icon);

  document.title = `${cfg.appName} — Pondicherry University`;
}

export function detectStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: minimal-ui)').matches ||
      window.navigator?.standalone === true
  );
}

export function detectIosBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isAppleTouch = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return Boolean(isAppleTouch);
}

export async function registerScopedServiceWorker(pwaKey) {
  const cfg = getPwaConfig(pwaKey);
  if (!cfg || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register(cfg.sw, {
      scope: cfg.scope,
      updateViaCache: 'none'
    });
    return registration;
  } catch (err) {
    console.warn(`[PWA] Scoped SW registration skipped for ${cfg.key}:`, err?.message || err);
    return null;
  }
}
