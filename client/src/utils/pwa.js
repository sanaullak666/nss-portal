export const NSS_PU_APP = {
  key: 'nss-pu',
  appName: 'NSS PU',
  shortName: 'NSS PU',
  tagline: 'Pondicherry University NSS Portal',
  scope: '/',
  manifest: '/manifest.webmanifest',
  sw: '/sw.js',
  icon: '/pwa-icons/nss-pu-192.png',
  iconLarge: '/pwa-icons/nss-pu-512.png',
  themeColor: '#091442',
  bgClass: 'bg-[#991B1B]',
  bgHoverClass: 'hover:bg-[#B91C1C]',
  brandPanelClass: 'bg-[#091442]',
  badgeClass: 'bg-[#EEF2FF] text-[#0F1F5C] border-[#C7D2FE]'
};

export function getRoleDisplayLabel(role) {
  if (role === 'admin') return 'Administrator';
  if (role === 'coordinator') return 'Unit Leader';
  return 'Volunteer';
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

export async function registerUnifiedServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    // Clean up any legacy role-scoped SWs so only /sw.js controls the unified NSS PU app
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs
        .filter((reg) => {
          const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || reg.waiting?.scriptURL || '';
          return (
            scriptUrl.endsWith('/volunteer/sw.js') ||
            scriptUrl.endsWith('/coordinator/sw.js') ||
            scriptUrl.endsWith('/admin/sw.js')
          );
        })
        .map((reg) => reg.unregister())
    );

    const registration = await navigator.serviceWorker.register(NSS_PU_APP.sw, {
      scope: NSS_PU_APP.scope,
      updateViaCache: 'none'
    });
    return registration;
  } catch (err) {
    console.warn('[PWA] Service Worker registration skipped:', err?.message || err);
    return null;
  }
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
