import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  KeyRound,
  LogOut,
  Megaphone,
  Menu,
  Plus,
  QrCode,
  UserCircle,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { usePwa } from '../context/PwaContext';
import { NSS_PU_APP, getRoleDisplayLabel } from '../utils/pwa';
import {
  PwaHeaderInstallButton,
  PwaInstallBanner,
  PwaOfflineNotice
} from '../components/pwa/PwaInstallControl';
import {
  NotificationBell,
  PushEnableBanner,
  PushEnablePromptModal
} from '../components/pwa/NotificationControls';
import { CalendarHeaderButton } from '../components/pwa/CalendarButton';
import { LiquidNavbar } from '@/components/ui/liquid-glass-navbar';
import { MorphSearch } from '@/components/ui/morph-search';
import NssDynamicIsland from '@/components/ui/NssDynamicIsland';

function getNavGroups(role) {
  if (role === 'admin') {
    return [
      {
        heading: 'Overview',
        items: [
          { to: '/admin/dashboard', label: 'Analytics Dashboard', shortLabel: 'Overview', icon: BarChart3 }
        ]
      },
      {
        heading: 'Operations',
        items: [
          { to: '/admin/applicants', label: 'Applicants & Selection', shortLabel: 'Applicants', icon: CheckSquare },
          { to: '/admin/coordinators', label: 'Unit Leaders', shortLabel: 'Leaders', icon: Users },
          { to: '/admin/events', label: 'Events Overview', shortLabel: 'Events', icon: CalendarDays },
          { to: '/admin/attendance-report', label: 'Attendance Report', shortLabel: 'Attendance', icon: ClipboardCheck },
          { to: '/admin/od', label: 'OD Management', shortLabel: 'OD', icon: FileCheck2 }
        ]
      },
      {
        heading: 'Records & Outreach',
        items: [
          { to: '/admin/certificates', label: 'Certificates', shortLabel: 'Certificates', icon: Award },
          { to: '/admin/announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone }
        ]
      }
    ];
  }
  if (role === 'coordinator') {
    return [
      {
        heading: 'Overview',
        items: [
          { to: '/coordinator/dashboard', label: 'Unit Dashboard', shortLabel: 'Overview', icon: BarChart3 }
        ]
      },
      {
        heading: 'Unit Operations',
        items: [
          { to: '/coordinator/applicants', label: 'Unit Applicants', shortLabel: 'Applicants', icon: CheckSquare },
          { to: '/coordinator/events', label: 'Unit Events', shortLabel: 'Events', icon: CalendarDays },
          { to: '/coordinator/attendance-report', label: 'Attendance Report', shortLabel: 'Attendance', icon: ClipboardCheck }
        ]
      },
      {
        heading: 'Records & Outreach',
        items: [
          { to: '/coordinator/certificates', label: 'Certificates', shortLabel: 'Certificates', icon: Award },
          { to: '/coordinator/announcements', label: 'Unit Announcements', shortLabel: 'Notices', icon: Megaphone }
        ]
      }
    ];
  }
  return [
    {
      heading: 'Overview',
      items: [
        { to: '/volunteer/dashboard', label: 'My Dashboard', shortLabel: 'Overview', icon: BarChart3 }
      ]
    },
    {
      heading: 'Activities',
      items: [
        { to: '/volunteer/events', label: 'Events & Sign Up', shortLabel: 'Events', icon: CalendarDays },
        { to: '/volunteer/checkin', label: 'QR Attendance', shortLabel: 'Check-In', icon: QrCode },
        { to: '/volunteer/attendance-report', label: 'Attendance Report', shortLabel: 'Report', icon: ClipboardCheck },
        { to: '/volunteer/od', label: 'On-Duty (OD)', shortLabel: 'OD', icon: FileCheck2 }
      ]
    },
    {
      heading: 'Account',
      items: [
        { to: '/volunteer/certificates', label: 'My Certificates', shortLabel: 'Certificates', icon: Award },
        { to: '/volunteer/profile', label: 'My Profile', shortLabel: 'Profile', icon: UserCircle }
      ]
    }
  ];
}

function getQuickActions(role) {
  if (role === 'admin') {
    return [
      { to: '/admin/events', label: 'Manage Events', sub: 'Schedule or open NSS event', icon: CalendarDays },
      { to: '/admin/od', label: 'OD Application Windows', sub: 'Open & review On-Duty', icon: FileCheck2 },
      { to: '/admin/announcements', label: 'Send Broadcast', sub: 'Notify units or all volunteers', icon: Megaphone },
      { to: '/admin/certificates', label: 'Issue Certificates', sub: 'Event & completion PDFs', icon: Award }
    ];
  }
  if (role === 'coordinator') {
    return [
      { to: '/coordinator/events', label: 'Unit Events', sub: 'Create or manage live QR', icon: CalendarDays },
      { to: '/coordinator/attendance-report', label: 'Attendance Report', sub: 'Review unit participation', icon: ClipboardCheck },
      { to: '/coordinator/announcements', label: 'Unit Notice', sub: 'Broadcast to unit volunteers', icon: Megaphone },
      { to: '/coordinator/certificates', label: 'Unit Certificates', sub: 'Generate unit PDFs', icon: Award }
    ];
  }
  return [
    { to: '/volunteer/checkin', label: 'Live QR Check-In', sub: 'Scan QR or enter 6-digit code', icon: QrCode },
    { to: '/volunteer/events', label: 'Browse Open Events', sub: 'Sign up for unit activities', icon: CalendarDays },
    { to: '/volunteer/od', label: 'Apply for OD', sub: 'Open verified attendance ODs', icon: FileCheck2 },
    { to: '/volunteer/certificates', label: 'My Certificates', sub: 'Download verified PDFs', icon: Award }
  ];
}

function getInitials(name) {
  const parts = String(name || 'NSS')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function SlidingGlassyNav({
  navGroups,
  navItems,
  isExpandedView,
  currentPath,
  onItemClick
}) {
  const navRef = useRef(null);
  const [indicator, setIndicator] = useState({ top: 0, height: 40, visible: false });

  const isRouteActive = useCallback(
    (to) => currentPath === to || currentPath.startsWith(`${to}/`),
    [currentPath]
  );

  const measureIndicator = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector('[data-active="true"]');
    if (!activeEl) {
      setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setIndicator({
      top: activeEl.offsetTop,
      height: activeEl.offsetHeight,
      visible: true
    });
  }, []);

  useLayoutEffect(() => {
    measureIndicator();
  }, [measureIndicator, currentPath, isExpandedView]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => measureIndicator());
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [measureIndicator]);

  if (!isExpandedView) {
    return (
      <nav
        ref={navRef}
        aria-label="Primary portal navigation"
        className="relative flex-1 flex flex-col items-center gap-1.5 py-2 overflow-y-auto nss-glass-scroll w-full"
      >
        {/* Sliding White Pill Highlight for Collapsed Rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-10 rounded-full bg-white shadow-[0_6px_18px_rgba(255,255,255,0.34)] transition-[top,height,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            top: `${indicator.top}px`,
            height: `${indicator.height}px`,
            opacity: indicator.visible ? 1 : 0,
            transform: indicator.visible ? 'scale(1)' : 'scale(0.85)'
          }}
        />

        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              data-active={active ? 'true' : undefined}
              title={item.label}
              aria-label={item.label}
              className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 shrink-0 group ${
                active
                  ? 'text-[#091442] scale-105'
                  : 'text-white/75 hover:text-white hover:bg-white/14 active:scale-95'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] transition-transform duration-200 ${
                  active ? 'text-[#991B1B] scale-110' : 'group-hover:scale-110'
                }`}
                strokeWidth={active ? 2.1 : 1.8}
              />
            </NavLink>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      ref={navRef}
      aria-label="Primary portal navigation"
      className="relative flex-1 py-2 overflow-y-auto nss-glass-scroll space-y-2.5"
    >
      {/* Sliding White Cutout Indicator for Expanded Glassy Sidebar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 bg-white rounded-l-2xl shadow-[0_6px_22px_rgba(0,0,0,0.16)] transition-[top,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          top: `${indicator.top}px`,
          height: `${indicator.height}px`,
          opacity: indicator.visible ? 1 : 0
        }}
      />

      {navGroups.map((group) => (
        <div key={group.heading} className="space-y-1">
          <div className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45 select-none">
            {group.heading}
          </div>
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  data-active={active ? 'true' : undefined}
                  onClick={onItemClick}
                  className={`relative z-10 flex items-center gap-2.5 min-h-[40px] px-3 text-[13px] transition-all duration-200 group ${
                    active
                      ? 'text-[#091442] font-semibold rounded-l-2xl'
                      : 'mr-3 rounded-xl text-white/80 hover:bg-white/12 hover:text-white hover:translate-x-0.5 font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-all duration-200 ${
                      active
                        ? 'text-[#991B1B] scale-110'
                        : 'text-white/75 group-hover:text-white group-hover:scale-105'
                    }`}
                    strokeWidth={active ? 2.15 : 1.7}
                  />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const {
    notifications = [],
    unreadCount = 0,
    markAsRead,
    markAllAsRead
  } = useNotifications() || {};
  const { isStandalone, isOnline = true } = usePwa() || {};
  const navigate = useNavigate();
  const location = useLocation();

  // Animated mobile drawer states (keeps DOM mounted during close slide-out)
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const drawerTimerRef = useRef(null);

  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem('nss_glassy_sidebar_expanded');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [railPanel, setRailPanel] = useState(null); // null | 'quick' | 'notifications'
  const sidebarWrapRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  const navGroups = getNavGroups(user?.role);
  const navItems = navGroups.flatMap((g) => g.items);
  const quickActions = getQuickActions(user?.role);
  const mobileBottomItems = navItems.slice(0, 4);
  const roleLabel = getRoleDisplayLabel(user?.role);

  const activeNav = navItems.find(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
  );
  const contextTitle = location.pathname.includes('/live')
    ? 'Live Event Attendance'
    : activeNav?.label || `${NSS_PU_APP.appName} Portal`;
  const verticalSectionLabel = location.pathname.includes('/live')
    ? 'Live Session'
    : activeNav?.shortLabel || 'NSS Portal';

  const openMobileDrawer = useCallback(() => {
    if (drawerTimerRef.current) clearTimeout(drawerTimerRef.current);
    setDrawerMounted(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setDrawerVisible(true));
    });
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setDrawerVisible(false);
    setRailPanel(null);
    if (drawerTimerRef.current) clearTimeout(drawerTimerRef.current);
    drawerTimerRef.current = setTimeout(() => {
      setDrawerMounted(false);
    }, 300);
  }, []);

  useEffect(() => () => clearTimeout(drawerTimerRef.current), []);

  const toggleExpanded = () => {
    setRailPanel(null);
    setExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('nss_glassy_sidebar_expanded', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    setRailPanel(null);
    closeMobileDrawer();
  }, [location.pathname, closeMobileDrawer]);

  useEffect(() => {
    if (!railPanel) return;
    const handleOutside = (e) => {
      const inDesktop = sidebarWrapRef.current && sidebarWrapRef.current.contains(e.target);
      const inMobile = mobileDrawerRef.current && mobileDrawerRef.current.contains(e.target);
      if (!inDesktop && !inMobile) {
        setRailPanel(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [railPanel]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderGlassySidebarBody = ({ isMobileDrawer = false }) => {
    const isExpandedView = isMobileDrawer || expanded;

    // Collapsed Desktop Pill Rail (V12 Glassy Capsule)
    if (!isExpandedView) {
      return (
        <div
          key="collapsed-rail"
          className="nss-sidebar-content-enter relative flex flex-col items-center justify-between w-[72px] h-full rounded-[34px] py-3.5 px-2 text-white border border-white/25 shadow-[0_22px_50px_-10px_rgba(9,20,66,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,20,66,0.94) 0%, rgba(15,31,92,0.9) 55%, rgba(12,24,72,0.96) 100%)'
          }}
        >
          {/* Top Expand Toggle */}
          <div className="flex flex-col items-center gap-2.5 w-full">
            <button
              type="button"
              onClick={toggleExpanded}
              title="Expand Glassy Sidebar"
              aria-label="Expand sidebar"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 hover:scale-105 active:scale-95 border border-white/25 text-white flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs"
            >
              <ChevronRight className="w-4 h-4 transition-transform duration-200" strokeWidth={2} />
            </button>
            <div className="w-8 h-px bg-white/15" />
          </div>

          {/* Center Sliding Nav Icons */}
          <SlidingGlassyNav
            navGroups={navGroups}
            navItems={navItems}
            isExpandedView={false}
            currentPath={location.pathname}
          />

          {/* Bottom Utility Icons + User Avatar */}
          <div className="flex flex-col items-center gap-1.5 w-full pt-2 border-t border-white/15">
            <button
              type="button"
              onClick={() => setRailPanel((prev) => (prev === 'notifications' ? null : 'notifications'))}
              title="Notifications"
              aria-label="Notifications"
              className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 ${
                railPanel === 'notifications'
                  ? 'bg-white text-[#091442] shadow-sm'
                  : 'text-white/75 hover:text-white hover:bg-white/14'
              }`}
            >
              <Bell className="w-4 h-4" strokeWidth={1.8} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-[#091442] animate-pulse" />
              )}
            </button>
            <NavLink
              to="/change-password"
              title="Change Password"
              aria-label="Change Password"
              className={({ isActive }) =>
                `w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 ${
                  isActive
                    ? 'bg-white text-[#091442] shadow-sm'
                    : 'text-white/75 hover:text-white hover:bg-white/14'
                }`
              }
            >
              <KeyRound className="w-4 h-4" strokeWidth={1.8} />
            </NavLink>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="w-9 h-9 rounded-full flex items-center justify-center text-red-200 hover:bg-red-500/25 hover:text-white hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.8} />
            </button>
            <div
              title={`${user?.name || 'User'} (${roleLabel})`}
              className="mt-1 w-10 h-10 rounded-full bg-gradient-to-br from-[#991B1B] to-[#DC2626] border-2 border-white/40 text-white text-xs font-bold flex items-center justify-center shadow-sm select-none"
            >
              {getInitials(user?.name)}
            </div>
          </div>
        </div>
      );
    }

    // Expanded V12 Dual-Pane Glassy Card (Navy Frosted Left + Integrated White Right Rail)
    return (
      <div
        key={isMobileDrawer ? 'mobile-drawer-card' : 'expanded-card'}
        className={`nss-sidebar-content-enter relative flex h-full w-full overflow-hidden border border-white/25 shadow-[0_24px_56px_-12px_rgba(9,20,66,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl ${
          isMobileDrawer ? 'rounded-r-[28px]' : 'rounded-[28px]'
        }`}
      >
        {/* LEFT PANE: Dark Navy Frosted Glass Navigation */}
        <div
          className="relative flex-1 min-w-0 flex flex-col justify-between py-4 pl-3.5 pr-0 text-white"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,20,66,0.96) 0%, rgba(15,31,92,0.93) 52%, rgba(10,20,64,0.97) 100%)'
          }}
        >
          {isMobileDrawer && railPanel === 'quick' && (
            <div className="absolute inset-2 z-20 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E2E8F0] shadow-xl p-3.5 flex flex-col text-[#172033] nss-popover-enter">
              <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#E2E8F0]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Quick Actions
                </span>
                <button
                  type="button"
                  onClick={() => setRailPanel(null)}
                  className="p-1 rounded-full hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1.5">
                {quickActions.map((qa) => {
                  const QIcon = qa.icon;
                  return (
                    <Link
                      key={qa.to + qa.label}
                      to={qa.to}
                      onClick={() => {
                        setRailPanel(null);
                        closeMobileDrawer();
                      }}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] transition-colors"
                    >
                      <div className="w-8 h-8 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0">
                        <QIcon className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#172033] truncate">{qa.label}</div>
                        <div className="text-[11px] text-[#64748B] truncate">{qa.sub}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {isMobileDrawer && railPanel === 'notifications' && (
            <div className="absolute inset-2 z-20 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden text-[#172033] nss-popover-enter">
              <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#172033]">Notifications</div>
                  <div className="text-[10px] text-[#64748B]">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRailPanel(null)}
                  className="p-1 rounded-full hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#64748B]">
                    No recent notifications within the last 48 hours.
                  </div>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.is_read && markAsRead) markAsRead(n.id);
                        setRailPanel(null);
                        closeMobileDrawer();
                        if (n.url) navigate(n.url);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-[#F8FAFC] cursor-pointer transition-colors ${
                        n.is_read ? '' : 'bg-[#FEF2F2]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#172033] truncate">{n.title}</span>
                        {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2">{n.body}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Brand Header */}
          <div className="pr-3 pb-3 flex items-center gap-2.5 border-b border-white/10">
            <div className="w-9 h-9 rounded-full bg-white p-0.5 shadow-sm shrink-0">
              <img
                src={NSS_PU_APP.icon}
                alt={NSS_PU_APP.appName}
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">
                {NSS_PU_APP.appName}
              </div>
              <div className="text-[11px] font-medium text-white/70 truncate">
                {roleLabel}
                {user?.unit_number ? ` · ${user.unit_number}` : ''}
              </div>
            </div>
          </div>

          {/* Grouped Navigation Items with V12 Smooth Sliding White Cutout */}
          <SlidingGlassyNav
            navGroups={navGroups}
            navItems={navItems}
            isExpandedView
            currentPath={location.pathname}
            onItemClick={() => isMobileDrawer && closeMobileDrawer()}
          />

          {/* Bottom User Profile Pill */}
          <div className="pt-3 pr-3 border-t border-white/12">
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-2xl bg-white/10 border border-white/12 transition-colors hover:bg-white/14">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#991B1B] to-[#DC2626] border border-white/30 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user?.name)}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
                <div className="text-[10px] text-white/65 truncate">{user?.email}</div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Integrated White Utility Strip */}
        <div className="w-[48px] shrink-0 bg-white/95 backdrop-blur-xl text-[#172033] flex flex-col items-center justify-between py-3.5 px-1.5 border-l border-white/50">
          <div className="flex flex-col items-center gap-2">
            {/* Collapse / Close Button */}
            <button
              type="button"
              onClick={() => (isMobileDrawer ? closeMobileDrawer() : toggleExpanded())}
              title={isMobileDrawer ? 'Close Menu' : 'Collapse Sidebar'}
              aria-label={isMobileDrawer ? 'Close menu' : 'Collapse sidebar'}
              className="w-8 h-8 rounded-full bg-[#091442] hover:bg-[#991B1B] hover:scale-105 active:scale-95 text-white flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs"
            >
              {isMobileDrawer ? (
                <X className="w-4 h-4" strokeWidth={2} />
              ) : (
                <ChevronLeft className="w-4 h-4 transition-transform duration-200" strokeWidth={2} />
              )}
            </button>

            <div className="w-5 h-px bg-[#E2E8F0] my-0.5" />

            {/* Quick Actions (+) */}
            <button
              type="button"
              onClick={() => setRailPanel((prev) => (prev === 'quick' ? null : 'quick'))}
              title="Quick Actions"
              aria-label="Quick Actions"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 ${
                railPanel === 'quick'
                  ? 'bg-[#991B1B] text-white shadow-xs rotate-45'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033]'
              }`}
            >
              <Plus className="w-4 h-4 transition-transform duration-200" strokeWidth={2} />
            </button>

            {/* Notifications Quick Drawer */}
            <button
              type="button"
              onClick={() =>
                setRailPanel((prev) => (prev === 'notifications' ? null : 'notifications'))
              }
              title="Notifications"
              aria-label="Notifications"
              className={`relative w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 ${
                railPanel === 'notifications'
                  ? 'bg-[#172033] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033]'
              }`}
            >
              <Bell className="w-4 h-4" strokeWidth={1.85} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#DC2626] text-white text-[9px] font-bold flex items-center justify-center leading-none border border-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Change Password */}
            <NavLink
              to="/change-password"
              onClick={() => isMobileDrawer && closeMobileDrawer()}
              title="Change Password"
              aria-label="Change Password"
              className={({ isActive }) =>
                `w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 ${
                  isActive
                    ? 'bg-[#172033] text-white shadow-xs'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033]'
                }`
              }
            >
              <KeyRound className="w-4 h-4" strokeWidth={1.85} />
            </NavLink>

            {/* Public Site */}
            {!isStandalone && (
              <Link
                to="/"
                title="Public Website"
                aria-label="Public Website"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033] hover:scale-105 active:scale-95 transition-all duration-200"
              >
                <ExternalLink className="w-4 h-4" strokeWidth={1.85} />
              </Link>
            )}

            {/* Sign Out */}
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#991B1B] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          {/* Animated Vertical Section Label */}
          <div className="py-2 flex items-center justify-center overflow-hidden">
            <span
              key={verticalSectionLabel}
              className="nss-vertical-label-enter text-[9px] font-bold uppercase tracking-[0.24em] text-[#94A3B8] select-none whitespace-nowrap"
              style={{ writingMode: 'vertical-rl' }}
            >
              {verticalSectionLabel}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F6FA] text-[#172033]">
      <PwaOfflineNotice />

      {/* Mobile App Header (< lg) */}
      <header className="lg:hidden sticky top-0 z-[var(--z-sticky)] bg-white/95 backdrop-blur-md text-[#172033] px-3.5 pt-[env(safe-area-inset-top)] min-h-[56px] flex items-center justify-between gap-2 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={openMobileDrawer}
            className="p-2 rounded-xl hover:bg-[#F1F5F9] active:scale-95 shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#172033] transition-all"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" strokeWidth={1.75} />
          </button>
          <img
            src={NSS_PU_APP.icon}
            alt={NSS_PU_APP.appName}
            className="w-7 h-7 rounded-lg border border-[#E2E8F0] bg-white shrink-0"
          />
          <div className="min-w-0">
            <div className="font-bold text-sm truncate leading-tight text-[#172033]">
              {NSS_PU_APP.appName} &middot; {roleLabel}
            </div>
            <div className="text-[11px] text-[#64748B] truncate leading-tight">
              {user?.unit_number ? `${user.unit_number} · ` : ''}
              {contextTitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <CalendarHeaderButton />
          <NotificationBell variant="light" />
          <PwaHeaderInstallButton />
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-xl hover:bg-[#FEF2F2] text-[#64748B] hover:text-[#991B1B] min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Mobile Glassy Sidebar Drawer with Smooth Slide-In / Slide-Out */}
      {drawerMounted && (
        <div className="fixed inset-0 z-[var(--z-modal)] lg:hidden flex">
          <div
            className={`fixed inset-0 z-[var(--z-backdrop)] nss-glass-backdrop transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              drawerVisible ? 'opacity-100' : 'opacity-0'
            }`}
            onClick={closeMobileDrawer}
          />
          <aside
            ref={mobileDrawerRef}
            className={`relative w-[300px] max-w-[88vw] h-full z-[var(--z-modal)] pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              drawerVisible ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {renderGlassySidebarBody({ isMobileDrawer: true })}
          </aside>
        </div>
      )}

      {/* Desktop + Main Bento Workspace */}
      <div className="flex-1 flex max-w-[1480px] w-full mx-auto">
        {/* Desktop Floating Glassy Sidebar V12 */}
        <aside
          ref={sidebarWrapRef}
          aria-label="Portal Glassy Sidebar"
          className={`hidden lg:block shrink-0 py-4 pl-4 pr-2 z-[var(--z-floating)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            expanded ? 'w-[316px]' : 'w-[92px]'
          }`}
        >
          <div className="sticky top-4 h-[calc(100dvh-2rem)] relative">
            {renderGlassySidebarBody({ isMobileDrawer: false })}

            {/* Floating Quick Actions Popover beside Sidebar Rail */}
            {railPanel === 'quick' && (
              <div className="absolute left-full top-12 ml-3 w-72 rounded-2xl nss-glass-popover p-3.5 z-[var(--z-popover)] nss-popover-enter">
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#E2E8F0]">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Quick Actions
                  </span>
                  <button
                    type="button"
                    onClick={() => setRailPanel(null)}
                    className="p-1 rounded-full hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {quickActions.map((qa) => {
                    const QIcon = qa.icon;
                    return (
                      <Link
                        key={qa.to + qa.label}
                        to={qa.to}
                        onClick={() => setRailPanel(null)}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] transition-all duration-150 hover:translate-x-0.5 group"
                      >
                        <div className="w-8 h-8 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0 group-hover:bg-[#991B1B] group-hover:text-white transition-colors">
                          <QIcon className="w-4 h-4" strokeWidth={1.75} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#172033] truncate">{qa.label}</div>
                          <div className="text-[11px] text-[#64748B] truncate">{qa.sub}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Floating Notifications Popover beside Sidebar Rail */}
            {railPanel === 'notifications' && (
              <div className="absolute left-full top-20 ml-3 w-80 rounded-2xl nss-glass-popover overflow-hidden z-[var(--z-popover)] nss-popover-enter">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#172033]">Notifications</div>
                    <div className="text-[11px] text-[#64748B]">
                      {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {unreadCount > 0 && markAllAsRead && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] text-[11px] font-semibold text-[#172033] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <CheckCheck className="w-3 h-3 text-[#15803D]" /> Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRailPanel(null)}
                      className="p-1 rounded-full hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#64748B]">
                      No recent notifications within the last 48 hours.
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.is_read && markAsRead) markAsRead(n.id);
                          setRailPanel(null);
                          if (n.url) navigate(n.url);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
                          n.is_read ? '' : 'bg-[#FEF2F2]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#172033] truncate">{n.title}</span>
                          {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />}
                        </div>
                        <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2">{n.body}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content Canvas with Route Section Transition */}
        <main className="flex-1 min-w-0 px-4 pt-4 sm:px-6 sm:pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:py-5 lg:pr-7 lg:pl-4 lg:pb-10 space-y-5">
          {/* Desktop Slim Context & Utility Strip */}
          <div className="hidden lg:flex relative z-[var(--z-sticky)] items-center justify-between gap-4 bg-white/85 backdrop-blur-md rounded-2xl border border-[#E2E8F0] px-4 py-2.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="px-3 py-1 rounded-full bg-[#F1F5F9] text-[#172033] text-xs font-bold shrink-0">
                {roleLabel}
                {user?.unit_number ? ` · ${user.unit_number}` : ''}
              </span>
              <span className="text-xs font-medium text-[#64748B] truncate">{contextTitle}</span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <MorphSearch
                size="sm"
                align="right"
                showPickedHint={false}
                clearOnSelect
                openWidthClassName="w-64"
                className="w-auto max-w-none"
                placeholder="Jump to section…"
                suggestions={navItems.map((i) => i.label)}
                onSearch={(query) => {
                  const q = String(query || '').trim().toLowerCase();
                  if (!q) return;
                  const match =
                    navItems.find((i) => i.label.toLowerCase() === q) ||
                    navItems.find(
                      (i) =>
                        i.label.toLowerCase().includes(q) ||
                        i.shortLabel.toLowerCase().includes(q)
                    );
                  if (match?.to) navigate(match.to);
                }}
              />
              <CalendarHeaderButton />
              <NotificationBell variant="light" />
              <PwaHeaderInstallButton />
              {!isStandalone && (
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#172033] transition-colors"
                >
                  Public Site <ExternalLink className="w-3 h-3 text-[#64748B]" strokeWidth={1.75} />
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-xs font-semibold text-[#475569] hover:text-[#991B1B] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} /> Sign Out
              </button>
            </div>
          </div>

          <NssDynamicIsland
            role={user?.role}
            roleLabel={roleLabel}
            unitNumber={user?.unit_number}
            unreadCount={unreadCount}
            isOnline={isOnline}
            latestNotification={notifications.find((n) => !n.is_read) || notifications[0] || null}
            onOpenNotification={(n) => {
              if (!n.is_read && markAsRead) markAsRead(n.id);
              if (n.url) navigate(n.url);
            }}
            onNavigate={(path) => navigate(path)}
          />
          <PwaInstallBanner />
          <PushEnableBanner />
          <PushEnablePromptModal />
          <div key={location.pathname} className="nss-page-enter space-y-5">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Navigation Bar */}
      <div className="lg:hidden fixed bottom-3 inset-x-0 z-[var(--z-sticky)] flex justify-center px-3 pb-[env(safe-area-inset-bottom)] pointer-events-none">
        <LiquidNavbar
          className="pointer-events-auto shadow-lg"
          tone="light"
          compact={true}
          sound={false}
          active={(() => {
            const idx = mobileBottomItems.findIndex(
              (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
            );
            return idx;
          })()}
          items={[
            ...mobileBottomItems.map((item) => {
              const Icon = item.icon;
              return {
                to: item.to,
                label: item.shortLabel,
                icon: <Icon className="w-4 h-4" strokeWidth={1.75} />,
                fx: 'pop'
              };
            }),
            {
              label: 'More',
              icon: <Menu className="w-4 h-4" strokeWidth={1.75} />,
              fx: 'pop',
              isMore: true
            }
          ]}
          onChange={(_, item) => {
            if (item?.isMore) {
              openMobileDrawer();
            } else if (item?.to) {
              navigate(item.to);
            }
          }}
        />
      </div>
    </div>
  );
}
