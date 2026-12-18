import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BellOff,
  BellRing,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  FileCheck2,
  Megaphone,
  MessageCircle,
  Send,
  UserPlus,
  X
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { usePwa } from '../../context/PwaContext';
import { useToast } from '../../context/ToastContext';
import GlassModal from '../ui/GlassModal';
import GlassPopover from '../ui/GlassPopover';
import GlassBottomSheet from '../ui/GlassBottomSheet';
import { useIsMobile } from '../ui/OverlayPortal';

function getCategoryMeta(category) {
  switch (category) {
    case 'od':
      return { icon: FileCheck2, bg: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'attendance':
      return { icon: ClipboardCheck, bg: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'event':
      return { icon: CalendarDays, bg: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'certificate':
      return { icon: Award, bg: 'bg-purple-50 text-purple-700 border-purple-200' };
    case 'announcement':
      return { icon: Megaphone, bg: 'bg-red-50 text-[#991B1B] border-red-200' };
    case 'registration':
      return { icon: UserPlus, bg: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    default:
      return { icon: Bell, bg: 'bg-slate-50 text-slate-700 border-slate-200' };
  }
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export function PushEnableBanner() {
  const {
    pushSupported,
    pushConfigured,
    pushSubscribed,
    permission,
    showEnableBanner,
    bannerSuppressed,
    pushBusy,
    enablePushNotifications,
    dismissBanner
  } = useNotifications();
  const { isIos, isStandalone, setIosGuideOpen } = usePwa();
  const toast = useToast();

  // iOS Safari browser tab (not installed to Home Screen yet): show install-to-enable guidance banner
  if (isIos && !isStandalone && !pushSupported && !bannerSuppressed) {
    return (
      <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/80 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#091442] text-white flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-[#0F1F5C]">
              Install NSS PU on Home Screen for Push Alerts
            </div>
            <div className="text-[11px] sm:text-xs text-[#475569] leading-snug mt-0.5">
              On iPhone/iPad (iOS 16.4+), push notifications work only when opened from the installed Home-Screen icon.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setIosGuideOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] lg:min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#991B1B] hover:bg-[#B91C1C] cursor-pointer transition-colors"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" />
            How to Enable
          </button>
          <button
            type="button"
            onClick={dismissBanner}
            className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-xl text-[#64748B] hover:bg-white/80 cursor-pointer"
            aria-label="Dismiss iOS notification guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Permission previously blocked in OS/browser: show clear recovery banner unless dismissed
  if (pushSupported && pushConfigured && !pushSubscribed && permission === 'denied' && !bannerSuppressed) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-start sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
            <BellOff className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-amber-950">
              Push Notifications Are Blocked
            </div>
            <div className="text-[11px] sm:text-xs text-amber-900/90 leading-snug mt-0.5">
              {isIos
                ? 'You are missing live attendance & OD alerts. Re-enable in iOS Settings > Notifications > NSS PU.'
                : 'You are missing live attendance, OD & event alerts. Allow Notifications in your browser/app settings and reload.'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissBanner}
          className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-xl text-amber-800 hover:bg-white/70 cursor-pointer shrink-0"
          aria-label="Dismiss blocked notifications notice"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (!showEnableBanner) return null;

  const handleEnable = async () => {
    const res = await enablePushNotifications();
    if (res.ok) {
      toast.success(
        'Push alerts enabled for events, attendance, OD updates, certificates & notices.',
        'Notifications Enabled'
      );
    } else if (res.error) {
      toast.warning(res.error, 'Notification Setup');
    }
  };

  return (
    <div className="rounded-2xl border border-[#C7D2FE] bg-[#EEF2FF]/80 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-[#091442] text-white flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#0F1F5C]">
            Enable NSS PU Push Notifications
          </div>
          <div className="text-[11px] sm:text-xs text-[#475569] leading-snug mt-0.5">
            Get instant alerts when events open or go live, OD windows open, or applications are approved.
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
        <button
          type="button"
          onClick={handleEnable}
          disabled={pushBusy}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-[44px] lg:min-h-[38px] rounded-xl text-xs font-semibold text-white bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          {pushBusy ? 'Enabling...' : 'Enable Notifications'}
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-xl text-[#64748B] hover:bg-white/80 cursor-pointer"
          aria-label="Dismiss notification prompt"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function PushEnablePromptModal() {
  const {
    showEnablePromptModal,
    pushBusy,
    telegramConfigured,
    telegramLinked,
    telegramBusy,
    enablePushNotifications,
    connectTelegram,
    dismissPromptModal
  } = useNotifications();
  const { isIos, isStandalone } = usePwa();
  const toast = useToast();

  const handleEnable = async () => {
    const res = await enablePushNotifications();
    if (res.ok) {
      toast.success(
        'Push alerts enabled for live QR attendance, OD windows, event openings & notices.',
        'Notifications Enabled'
      );
    } else if (res.error) {
      toast.warning(res.error, 'Notification Setup');
      dismissPromptModal();
    }
  };

  const handleTelegramConnect = async () => {
    const res = await connectTelegram();
    if (res.ok) {
      toast.info(
        `Tap Start in @${res.botUsername || 'PU_NSS_Bot'} inside Telegram to complete linking.`,
        'Opening Telegram'
      );
    } else if (res.error) {
      toast.warning(res.error, 'Telegram Setup');
    }
  };

  return (
    <GlassModal
      open={showEnablePromptModal}
      onClose={dismissPromptModal}
      size="sm"
      busy={pushBusy}
      title="Enable NSS PU Notifications"
      subtitle="Stay updated even when the app is closed"
      headerBadge={
        <div className="w-10 h-10 rounded-xl bg-[#991B1B] text-white flex items-center justify-center shrink-0">
          <BellRing className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex flex-col gap-2">
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              disabled={pushBusy}
              onClick={dismissPromptModal}
              className="px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#475569] cursor-pointer"
            >
              Remind Me Later
            </button>
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnable}
              className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              {pushBusy ? 'Enabling...' : 'Enable Notifications'}
            </button>
          </div>
          {telegramConfigured && !telegramLinked && (
            <button
              type="button"
              disabled={telegramBusy}
              onClick={handleTelegramConnect}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] sm:min-h-[38px] rounded-xl border border-[#0284C7]/30 bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold cursor-pointer transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {telegramBusy ? 'Opening Telegram...' : 'Also Connect Telegram Alerts'}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-3 text-xs text-[#475569] leading-relaxed">
        <p className="text-[#172033] font-medium">
          Allow notifications on this device so you never miss time-sensitive NSS PU updates:
        </p>
        <ul className="space-y-2">
          <li className="flex items-start gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
            <span><strong className="text-[#172033]">Live Attendance:</strong> Instant alert when QR / 6-digit check-in goes live.</span>
          </li>
          <li className="flex items-start gap-2">
            <FileCheck2 className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <span><strong className="text-[#172033]">On-Duty (OD) Windows:</strong> Alerts when eligible OD forms open or get approved/rejected.</span>
          </li>
          <li className="flex items-start gap-2">
            <CalendarDays className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
            <span><strong className="text-[#172033]">Events &amp; Notices:</strong> Event openings, signup decisions, certificates &amp; announcements.</span>
          </li>
        </ul>
        {isIos && isStandalone && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#64748B]">
            Each iOS Home-Screen install has its own notification permission tied to your signed-in account.
          </div>
        )}
      </div>
    </GlassModal>
  );
}

export function NotificationBell({ variant = 'light' }) {
  const {
    notifications,
    unreadCount,
    pushSupported,
    pushConfigured,
    pushSubscribed,
    telegramConfigured,
    telegramBotUsername,
    telegramLinked,
    telegramUsername,
    telegramBusy,
    pushBusy,
    permission,
    enablePushNotifications,
    disablePushNotifications,
    connectTelegram,
    disconnectTelegram,
    sendTestPush,
    markAsRead,
    markAllAsRead
  } = useNotifications();
  const { isIos, isStandalone } = usePwa();
  const toast = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [tgFallbackUrl, setTgFallbackUrl] = useState('');
  const isMobile = useIsMobile();
  const triggerRef = useRef(null);

  const handleEnable = async () => {
    const res = await enablePushNotifications();
    if (res.ok) {
      toast.success('Device subscribed to NSS PU push alerts!', 'Notifications On');
    } else {
      toast.warning(res.error || 'Could not enable push notifications.', 'Notifications');
    }
  };

  const handleDisable = async () => {
    await disablePushNotifications();
    toast.info('Push alerts turned off for this device.', 'Notifications Off');
  };

  const handleConnectTelegram = async () => {
    const res = await connectTelegram();
    if (res.ok) {
      setTgFallbackUrl(res.deepLink);
      toast.info(
        `Telegram opened! Tap Start in @${res.botUsername || 'PU_NSS_Bot'} to finish linking.`,
        'Connect Telegram'
      );
    } else {
      toast.warning(res.error || 'Could not open Telegram link.', 'Telegram');
    }
  };

  const handleDisconnectTelegram = async () => {
    const res = await disconnectTelegram();
    if (res.ok) {
      setTgFallbackUrl('');
      toast.info('Telegram notifications disconnected for your account.', 'Telegram Unlinked');
    } else if (res.error) {
      toast.error(res.error, 'Error');
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const res = await sendTestPush();
      toast.success(res?.message || 'Test notification sent!', 'Test Sent');
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to send test push.', 'Test Failed');
    } finally {
      setTesting(false);
    }
  };

  const handleItemClick = async (item) => {
    if (!item.is_read) {
      markAsRead(item.id);
    }
    setOpen(false);
    if (item.url) {
      navigate(item.url);
    }
  };

  const buttonClasses =
    variant === 'dark'
      ? 'relative p-2 rounded-xl hover:bg-white/10 text-white min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition-colors'
      : 'relative p-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-[#172033] min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition-colors';

  const panelBody = (
    <div className="flex flex-col min-h-0 flex-1 text-[#172033]">
      {!isMobile && (
        <div className="px-4 py-3 bg-[#F8FAFC]/80 border-b border-[#E2E8F0]/80 flex items-center justify-between gap-2 shrink-0">
          <div>
            <div className="text-sm font-bold text-[#172033]">Notifications</div>
            <div className="text-[11px] text-[#64748B]">
              {unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
            </div>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1 min-h-[36px] px-2 text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
        </div>
      )}

      {isMobile && unreadCount > 0 && (
        <div className="px-4 py-2 bg-[#F8FAFC]/80 border-b border-[#E2E8F0]/80 flex justify-end shrink-0">
          <button
            type="button"
            onClick={markAllAsRead}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-2 text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" /> Mark all read
          </button>
        </div>
      )}

      {/* Push Subscription Controls */}
      <div className="px-4 py-2.5 border-b border-[#E2E8F0]/80 bg-white/75 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        {!pushSupported ? (
          <span className="text-[#64748B] leading-relaxed">
            {isIos && !isStandalone
              ? 'On iPhone/iPad (iOS 16.4+), push alerts work only inside the Home-Screen-installed NSS PU app (Safari > Share > Add to Home Screen). Each install has its own notification permission.'
              : 'Push alerts are not supported in this browser.'}
          </span>
        ) : !pushConfigured ? (
          <span className="text-[#64748B]">Server push keys pending setup; in-app alerts are active.</span>
        ) : pushSubscribed ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold">
              <BellRing className="w-3.5 h-3.5" /> Push alerts active
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="inline-flex items-center gap-1 px-3 min-h-[44px] md:min-h-[30px] rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[11px] font-semibold text-[#172033] cursor-pointer"
              >
                <Send className="w-3 h-3" /> {testing ? 'Sending...' : 'Test'}
              </button>
              <button
                type="button"
                onClick={handleDisable}
                disabled={pushBusy}
                className="inline-flex items-center gap-1 px-2.5 min-h-[44px] md:min-h-[30px] rounded-lg text-[11px] font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
              >
                <BellOff className="w-3 h-3" /> Mute
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="text-[#64748B] leading-relaxed">
              {permission === 'denied'
                ? isIos
                  ? 'Blocked on this iOS install. Re-enable in iOS Settings > Notifications > NSS PU.'
                  : 'Blocked in browser settings. Allow notifications for this site to enable push alerts.'
                : isIos && isStandalone
                ? 'Enable alerts for this Home-Screen NSS PU app (each install has its own permission).'
                : 'Turn on device alerts for OD, events & attendance.'}
            </span>
            {permission !== 'denied' && (
              <button
                type="button"
                onClick={handleEnable}
                disabled={pushBusy}
                className="inline-flex items-center gap-1 px-3 min-h-[44px] md:min-h-[32px] rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer"
              >
                <BellRing className="w-3 h-3" /> {pushBusy ? 'Enabling...' : 'Enable Push'}
              </button>
            )}
          </>
        )}
      </div>

      {/* Telegram Instant Alerts & OTP Control */}
      {telegramConfigured && (
        <div className="px-4 py-2.5 border-b border-[#E2E8F0]/80 bg-[#F0F9FF]/60 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          {telegramLinked ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-[#0369A1] font-semibold">
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                Telegram active{telegramUsername ? ` (@${telegramUsername})` : ''}
              </span>
              <div className="flex items-center gap-2">
                {!pushSubscribed && (
                  <button
                    type="button"
                    onClick={handleTest}
                    disabled={testing}
                    className="inline-flex items-center gap-1 px-3 min-h-[44px] md:min-h-[30px] rounded-lg border border-[#BAE6FD] bg-white hover:bg-[#F0F9FF] text-[11px] font-semibold text-[#0369A1] cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> {testing ? 'Sending...' : 'Test'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDisconnectTelegram}
                  disabled={telegramBusy}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[44px] md:min-h-[30px] rounded-lg text-[11px] font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[#0F172A] font-medium block">
                  Get instant alerts{telegramBotUsername ? ` via @${telegramBotUsername}` : ' via Telegram'}
                </span>
                {tgFallbackUrl && (
                  <a
                    href={tgFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#0369A1] underline font-semibold inline-block mt-0.5"
                  >
                    Open Telegram Bot &rarr;
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={handleConnectTelegram}
                disabled={telegramBusy}
                className="inline-flex items-center gap-1 px-3 min-h-[44px] md:min-h-[32px] rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-semibold cursor-pointer shrink-0"
              >
                <MessageCircle className="w-3 h-3" /> {telegramBusy ? 'Linking...' : 'Connect Telegram'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
        {notifications.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-[#64748B]">
            No notifications yet. Events, OD updates, attendance & notices will appear here.
          </div>
        ) : (
          notifications.map((item) => {
            const meta = getCategoryMeta(item.category);
            const Icon = meta.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleItemClick(item)}
                className={`w-full text-left px-4 py-3 min-h-[48px] flex items-start gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
                  item.is_read ? 'bg-transparent' : 'bg-[#FEF2F2]/55'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${meta.bg}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#172033] truncate">{item.title}</span>
                    <span className="text-[10px] text-[#64748B] shrink-0">
                      {formatTimeAgo(item.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] mt-0.5 line-clamp-2">{item.body}</p>
                </div>
                {!item.is_read && <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0 mt-2" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((p) => !p)}
        className={buttonClasses}
        aria-label={
          pushConfigured && pushSupported && !pushSubscribed
            ? 'Open notifications (push alerts disabled)'
            : 'Open notifications'
        }
      >
        <Bell className="w-4 h-4" strokeWidth={1.75} />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center leading-none border border-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : (
          pushConfigured &&
          pushSupported &&
          !pushSubscribed && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 border border-white"
              title="Enable push notifications"
            />
          )
        )}
      </button>

      {open &&
        (isMobile ? (
          <GlassBottomSheet
            open={open}
            onClose={() => setOpen(false)}
            title="Notifications"
            subtitle={unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
          >
            {panelBody}
          </GlassBottomSheet>
        ) : (
          <GlassPopover
            open={open}
            anchorRef={triggerRef}
            onClose={() => setOpen(false)}
            role="dialog"
            align="right"
            minWidth={340}
            maxWidth={384}
            preferredMaxHeight={440}
          >
            {panelBody}
          </GlassPopover>
        ))}
    </div>
  );
}
