import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePwa } from '../../context/PwaContext';

export function PwaOfflineNotice() {
  const { isOnline, appConfig } = usePwa();
  if (isOnline || !appConfig) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 text-xs flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
      <span>
        You are offline. Live {appConfig.appName} actions (login, attendance, QR scan, OD &amp; approvals) require internet access.
      </span>
    </div>
  );
}

export function PwaHeaderInstallButton() {
  const { appConfig, canInstall, isStandalone, triggerInstall } = usePwa();
  if (!appConfig || isStandalone || !canInstall) return null;

  return (
    <button
      type="button"
      onClick={triggerInstall}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer transition-colors ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
    >
      <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      Install {appConfig.shortName}
    </button>
  );
}

export function PwaInstallBanner({ compact = false }) {
  const { appConfig, canInstall, isStandalone, showBanner, isIos, triggerInstall, dismissPromptBanner } = usePwa();

  if (!appConfig || isStandalone || !canInstall) return null;
  if (!compact && !showBanner) return null;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_4px_16px_rgba(15,23,42,0.06)] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src={appConfig.icon}
          alt={appConfig.appName}
          className="w-10 h-10 rounded-xl shrink-0 border border-[#E2E8F0]"
        />
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#172033] truncate">
            Install {appConfig.appName}
          </div>
          <div className="text-[11px] sm:text-xs text-[#64748B] truncate">
            {isIos
              ? 'Add to iPhone/iPad Home Screen for standalone app access.'
              : 'Launch directly from your home screen with its dedicated app icon.'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={triggerInstall}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold text-white cursor-pointer transition-colors ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          Install
        </button>
        {!compact && (
          <button
            type="button"
            onClick={dismissPromptBanner}
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
            aria-label="Dismiss install prompt"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function PwaIosInstallModal() {
  const { appConfig, iosGuideOpen, setIosGuideOpen } = usePwa();
  if (!iosGuideOpen || !appConfig) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src={appConfig.icon} alt={appConfig.appName} className="w-11 h-11 rounded-xl border border-[#E2E8F0]" />
            <div>
              <h3 className="text-sm font-bold text-[#172033]">Install {appConfig.appName}</h3>
              <p className="text-xs text-[#64748B]">iOS Safari Home Screen Setup</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIosGuideOpen(false)}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-[#475569] leading-relaxed">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#F1F5F9] text-[#172033] font-bold flex items-center justify-center shrink-0">1</span>
            <span>
              Tap the <strong className="inline-flex items-center gap-1 text-[#172033]"><Share className="w-3.5 h-3.5" /> Share</strong> button in Safari&apos;s toolbar.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#F1F5F9] text-[#172033] font-bold flex items-center justify-center shrink-0">2</span>
            <span>Scroll down and select <strong className="text-[#172033]">Add to Home Screen</strong>.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#F1F5F9] text-[#172033] font-bold flex items-center justify-center shrink-0">3</span>
            <span>Tap <strong className="text-[#172033]">Add</strong> to install {appConfig.shortName} as an independent app.</span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setIosGuideOpen(false)}
          className={`w-full min-h-[42px] rounded-xl text-xs font-semibold text-white cursor-pointer ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
        >
          Got It
        </button>
      </div>
    </div>
  );
}
