import { useEffect, useRef, useState } from 'react';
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
  Send,
  UserPlus,
  X
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { usePwa } from '../../context/PwaContext';
import { useToast } from '../../context/ToastContext';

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
  const { showEnableBanner, pushBusy, enablePushNotifications, dismissBanner } = useNotifications();
  const toast = useToast();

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
    <div className="rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/70 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-[#091442] text-white flex items-center justify-center shrink-0">
          <BellRing className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#0F1F5C] truncate">
            Enable NSS PU Push Notifications
          </div>
          <div className="text-[11px] sm:text-xs text-[#475569] truncate">
            Get instant alerts when events go live, OD windows open, or applications are approved.
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleEnable}
          disabled={pushBusy}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-lg text-xs font-semibold text-white bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer transition-colors"
        >
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          {pushBusy ? 'Enabling...' : 'Enable'}
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          className="p-2 rounded-lg text-[#64748B] hover:bg-white/80 cursor-pointer"
          aria-label="Dismiss notification prompt"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function NotificationBell({ variant = 'light' }) {
  const {
    notifications,
    unreadCount,
    pushSupported,
    pushConfigured,
    pushSubscribed,
    pushBusy,
    permission,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPush,
    markAsRead,
    markAllAsRead
  } = useNotifications();
  const { isIos, isStandalone } = usePwa();
  const toast = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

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
      ? 'relative p-2 rounded-lg hover:bg-white/10 text-white min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer'
      : 'relative p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-[#172033] flex items-center justify-center cursor-pointer transition-colors';

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={buttonClasses}
        aria-label="Open notifications"
      >
        <Bell className="w-4 h-4" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center leading-none border border-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-14 sm:top-full sm:mt-2 sm:w-96 bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_16px_40px_rgba(15,23,42,0.16)] z-50 overflow-hidden text-[#172033]">
          <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          {/* Push Subscription Controls */}
          <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
            {!pushSupported ? (
              <span className="text-[#64748B]">
                {isIos && !isStandalone
                  ? 'On iPhone/iPad, install NSS PU to Home Screen first to enable push notifications.'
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[11px] font-semibold text-[#172033] cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> {testing ? 'Sending...' : 'Test'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDisable}
                    disabled={pushBusy}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                  >
                    <BellOff className="w-3 h-3" /> Mute
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="text-[#64748B]">
                  {permission === 'denied'
                    ? 'Blocked in browser settings.'
                    : 'Turn on device alerts for OD, events & attendance.'}
                </span>
                {permission !== 'denied' && (
                  <button
                    type="button"
                    onClick={handleEnable}
                    disabled={pushBusy}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <BellRing className="w-3 h-3" /> {pushBusy ? 'Enabling...' : 'Enable Push'}
                  </button>
                )}
              </>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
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
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
                      item.is_read ? 'bg-white' : 'bg-[#FEF2F2]/40'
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
      )}
    </div>
  );
}
