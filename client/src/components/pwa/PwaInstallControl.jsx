import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePwa } from '../../context/PwaContext';
import GlassModal from '../ui/GlassModal';

export function PwaOfflineNotice() {
  const { isOnline, appConfig } = usePwa();
  if (isOnline) return null;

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
  if (isStandalone || !canInstall) return null;

  return (
    <button
      type="button"
      onClick={triggerInstall}
      className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] sm:min-h-[36px] py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer transition-colors ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
    >
      <Download className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
      Install {appConfig.shortName}
    </button>
  );
}

export function PwaInstallBanner({ compact = false }) {
  const { appConfig, canInstall, isStandalone, showBanner, isIos, triggerInstall, dismissPromptBanner } = usePwa();

  if (isStandalone || !canInstall) return null;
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
          <div className="text-[14px] font-semibold text-[#172033] truncate">
            Install {appConfig.appName} App
          </div>
          <div className="text-[13px] font-medium text-[#64748B] truncate">
            {isIos
              ? 'Add NSS PU to your iPhone/iPad Home Screen.'
              : 'Add NSS PU to your home screen for quick standalone access.'}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={triggerInstall}
          className={`inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-[14px] font-semibold text-white cursor-pointer transition-colors ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          Install
        </button>
        {!compact && (
          <button
            type="button"
            onClick={dismissPromptBanner}
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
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

  return (
    <GlassModal
      open={Boolean(iosGuideOpen)}
      onClose={() => setIosGuideOpen(false)}
      size="sm"
      title={`Install ${appConfig.appName}`}
      subtitle="iOS Safari Home Screen Setup"
      headerBadge={
        <img
          src={appConfig.icon}
          alt={appConfig.appName}
          className="w-10 h-10 rounded-xl border border-[#E2E8F0]"
        />
      }
      footer={
        <button
          type="button"
          onClick={() => setIosGuideOpen(false)}
          className={`w-full min-h-[44px] rounded-xl text-[14px] font-semibold text-white cursor-pointer ${appConfig.bgClass} ${appConfig.bgHoverClass}`}
        >
          Got It
        </button>
      }
    >
      <ol className="space-y-3 text-[15px] font-normal text-[#475569] leading-relaxed">
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#F1F5F9] text-[#172033] text-[13px] font-medium flex items-center justify-center shrink-0">1</span>
          <span>
            Tap the <span className="inline-flex items-center gap-1 font-medium text-[#172033]"><Share className="w-3.5 h-3.5" /> Share</span> button in Safari&apos;s toolbar.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#F1F5F9] text-[#172033] text-[13px] font-medium flex items-center justify-center shrink-0">2</span>
          <span>Scroll down and select <span className="font-medium text-[#172033]">Add to Home Screen</span>.</span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#F1F5F9] text-[#172033] text-[13px] font-medium flex items-center justify-center shrink-0">3</span>
          <span>Tap <span className="font-medium text-[#172033]">Add</span> to install {appConfig.shortName} on your home screen.</span>
        </li>
      </ol>
      <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] font-medium text-[#475569] leading-relaxed">
        Push Notifications (iOS 16.4+): Alerts work only when opened from the installed Home-Screen icon. Each Home-Screen install has its own permission; if blocked, re-enable in iOS Settings &gt; Notifications &gt; {appConfig.shortName}.
      </div>
    </GlassModal>
  );
}
