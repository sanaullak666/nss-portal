import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  detectIosBrowser,
  detectStandaloneMode,
  getPwaConfig,
  getPwaKeyFromPath,
  registerScopedServiceWorker,
  syncHeadForPwa
} from '../utils/pwa';

const PwaContext = createContext(null);

export function PwaProvider({ children }) {
  const location = useLocation();
  const pwaKey = useMemo(() => getPwaKeyFromPath(location.pathname), [location.pathname]);
  const appConfig = useMemo(() => getPwaConfig(pwaKey), [pwaKey]);

  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(() => detectStandaloneMode());
  const [isIos] = useState(() => detectIosBrowser());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [dismissedKeys, setDismissedKeys] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pu_nss_pwa_dismissed') || '{}');
    } catch {
      return {};
    }
  });
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  // Sync <head> metadata & register ONLY this app's scoped Service Worker
  useEffect(() => {
    syncHeadForPwa(pwaKey);
    if (pwaKey) {
      registerScopedServiceWorker(pwaKey);
    }
  }, [pwaKey]);

  // Listen for browser install events, standalone display-mode changes, and connectivity
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      // Capture install prompt strictly when user is inside one of the 3 app scopes
      if (getPwaKeyFromPath(window.location.pathname)) {
        setDeferredPrompt(e);
      }
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setIosGuideOpen(false);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
    const handleMediaChange = () => setIsStandalone(detectStandaloneMode());

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    mediaQuery?.addEventListener?.('change', handleMediaChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      mediaQuery?.removeEventListener?.('change', handleMediaChange);
    };
  }, []);

  // Reset captured prompt when switching across app scopes so it reflects the current scope
  useEffect(() => {
    setIosGuideOpen(false);
  }, [pwaKey]);

  const dismissPromptBanner = useCallback(() => {
    if (!pwaKey) return;
    setDismissedKeys((prev) => {
      const next = { ...prev, [pwaKey]: true };
      try {
        localStorage.setItem('pu_nss_pwa_dismissed', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [pwaKey]);

  const triggerInstall = useCallback(async () => {
    if (!appConfig || isStandalone) return { status: 'unavailable' };

    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setDeferredPrompt(null);
        setIsStandalone(true);
        return { status: 'accepted' };
      }
      return { status: 'dismissed' };
    }

    if (isIos) {
      setIosGuideOpen(true);
      return { status: 'ios_guide' };
    }

    return { status: 'unavailable' };
  }, [appConfig, deferredPrompt, isIos, isStandalone]);

  const canInstall = Boolean(appConfig && !isStandalone && (deferredPrompt || isIos));
  const showBanner = Boolean(canInstall && pwaKey && !dismissedKeys[pwaKey]);

  return (
    <PwaContext.Provider
      value={{
        pwaKey,
        appConfig,
        isStandalone,
        isIos,
        isOnline,
        canInstall,
        showBanner,
        iosGuideOpen,
        setIosGuideOpen,
        triggerInstall,
        dismissPromptBanner
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) throw new Error('usePwa must be used inside PwaProvider');
  return ctx;
}
