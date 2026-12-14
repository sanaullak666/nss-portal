import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  NSS_PU_APP,
  detectIosBrowser,
  detectStandaloneMode,
  registerUnifiedServiceWorker
} from '../utils/pwa';

const PwaContext = createContext(null);

export function PwaProvider({ children }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(() => detectStandaloneMode());
  const [isIos] = useState(() => detectIosBrowser());
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem('nss_pu_pwa_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    registerUnifiedServiceWorker();
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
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

  const dismissPromptBanner = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem('nss_pu_pwa_dismissed', '1');
    } catch {}
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) return { status: 'unavailable' };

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
  }, [deferredPrompt, isIos, isStandalone]);

  const canInstall = Boolean(!isStandalone && (deferredPrompt || isIos));
  const showBanner = Boolean(canInstall && !dismissed);

  return (
    <PwaContext.Provider
      value={{
        appConfig: NSS_PU_APP,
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
