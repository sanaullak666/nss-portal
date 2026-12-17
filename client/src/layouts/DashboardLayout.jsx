import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  KeyRound,
  LogOut,
  Megaphone,
  Menu,
  QrCode,
  UserCircle,
  Users,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwa } from '../context/PwaContext';
import { NSS_PU_APP, getRoleDisplayLabel } from '../utils/pwa';
import {
  PwaHeaderInstallButton,
  PwaInstallBanner,
  PwaOfflineNotice
} from '../components/pwa/PwaInstallControl';
import {
  NotificationBell,
  PushEnableBanner
} from '../components/pwa/NotificationControls';

function getNavItems(role) {
  if (role === 'admin') {
    return [
      { to: '/admin/dashboard', label: 'Analytics Dashboard', shortLabel: 'Overview', icon: BarChart3 },
      { to: '/admin/applicants', label: 'Applicants & Selection', shortLabel: 'Applicants', icon: CheckSquare },
      { to: '/admin/coordinators', label: 'Unit Leaders', shortLabel: 'Leaders', icon: Users },
      { to: '/admin/events', label: 'Events Overview', shortLabel: 'Events', icon: CalendarDays },
      { to: '/admin/attendance-report', label: 'Attendance Report', shortLabel: 'Attendance', icon: ClipboardCheck },
      { to: '/admin/od', label: 'OD Management', shortLabel: 'OD', icon: FileCheck2 },
      { to: '/admin/certificates', label: 'Certificates', shortLabel: 'Certs', icon: Award },
      { to: '/admin/announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone }
    ];
  }
  if (role === 'coordinator') {
    return [
      { to: '/coordinator/dashboard', label: 'Unit Dashboard', shortLabel: 'Overview', icon: BarChart3 },
      { to: '/coordinator/applicants', label: 'Unit Applicants', shortLabel: 'Applicants', icon: CheckSquare },
      { to: '/coordinator/events', label: 'Unit Events', shortLabel: 'Events', icon: CalendarDays },
      { to: '/coordinator/attendance-report', label: 'Attendance Report', shortLabel: 'Attendance', icon: ClipboardCheck },
      { to: '/coordinator/certificates', label: 'Certificates', shortLabel: 'Certs', icon: Award },
      { to: '/coordinator/announcements', label: 'Unit Announcements', shortLabel: 'Notices', icon: Megaphone }
    ];
  }
  return [
    { to: '/volunteer/dashboard', label: 'My Dashboard', shortLabel: 'Overview', icon: BarChart3 },
    { to: '/volunteer/events', label: 'Events & Sign Up', shortLabel: 'Events', icon: CalendarDays },
    { to: '/volunteer/checkin', label: 'QR Attendance', shortLabel: 'Check-In', icon: QrCode },
    { to: '/volunteer/attendance-report', label: 'Attendance Report', shortLabel: 'Report', icon: ClipboardCheck },
    { to: '/volunteer/od', label: 'On-Duty (OD)', shortLabel: 'OD', icon: FileCheck2 },
    { to: '/volunteer/certificates', label: 'My Certificates', shortLabel: 'Certs', icon: Award },
    { to: '/volunteer/profile', label: 'My Profile', shortLabel: 'Profile', icon: UserCircle }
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

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { isStandalone } = usePwa();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItems(user?.role);
  const mobileBottomItems = navItems.slice(0, 4);
  const roleLabel = getRoleDisplayLabel(user?.role);

  const activeNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const contextTitle = location.pathname.includes('/live')
    ? 'Live Event Attendance'
    : activeNav?.label || `${NSS_PU_APP.appName} Portal`;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const drawerLinkClass = ({ isActive }) =>
    `flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-white/[0.16] text-white border-l-2 border-amber-300'
        : 'text-slate-200/90 hover:bg-white/[0.08] hover:text-white'
    }`;

  const MobileDrawerContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-white/10 flex items-center gap-3">
        <img
          src={NSS_PU_APP.icon}
          alt={NSS_PU_APP.appName}
          className="w-9 h-9 rounded-xl border border-white/20 bg-white shrink-0"
        />
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{NSS_PU_APP.appName}</div>
          <div className="text-xs text-slate-300 truncate">
            {roleLabel}
            {user?.unit_number ? ` · ${user.unit_number}` : ''}
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="px-3 pt-1 pb-2 text-[10px] font-semibold tracking-wider uppercase text-slate-300/70">
          Navigation
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={drawerLinkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="w-4 h-4 shrink-0 opacity-85" strokeWidth={1.5} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <div className="px-3 py-2 rounded-xl bg-white/5 text-xs mb-1">
          <div className="font-medium text-white truncate">{user?.name}</div>
          <div className="text-slate-300 truncate">{user?.email}</div>
        </div>
        <NavLink
          to="/change-password"
          className={drawerLinkClass}
          onClick={() => setSidebarOpen(false)}
        >
          <KeyRound className="w-4 h-4 shrink-0 opacity-85" strokeWidth={1.5} />
          <span>Change Password</span>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors duration-150 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA] text-[#172033]">
      <PwaOfflineNotice />

      {/* Desktop V14 Top Floating Pill Navigation Bar */}
      <header className="hidden lg:block sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-[1440px] mx-auto h-16 px-5 xl:px-7 flex items-center justify-between gap-4">
          {/* Left Brand */}
          <Link
            to={navItems[0]?.to || '/'}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#991B1B] to-[#DC2626] p-0.5 shadow-[0_4px_12px_rgba(153,27,27,0.22)]">
              <img
                src={NSS_PU_APP.icon}
                alt={NSS_PU_APP.appName}
                className="w-full h-full rounded-[10px] bg-white object-cover"
              />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-[#172033] group-hover:text-[#991B1B] transition-colors">
                {NSS_PU_APP.appName}
              </div>
              <div className="text-[11px] font-medium text-[#64748B]">
                {roleLabel}
                {user?.unit_number ? ` · ${user.unit_number}` : ''}
              </div>
            </div>
          </Link>

          {/* Center Floating Pill Tabs */}
          <nav
            aria-label="Primary portal navigation"
            className="flex items-center gap-1 p-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0]/90 overflow-x-auto max-w-full"
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all duration-150 ${
                    isActive
                      ? 'bg-[#172033] text-white shadow-[0_2px_8px_rgba(23,32,51,0.18)]'
                      : 'text-[#64748B] hover:text-[#172033] hover:bg-white/70'
                  }`
                }
              >
                {item.shortLabel}
              </NavLink>
            ))}
          </nav>

          {/* Right Utilities & User Profile Pill */}
          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell variant="light" />
            <PwaHeaderInstallButton />
            {!isStandalone && (
              <Link
                to="/"
                title="Public Website"
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#475569] hover:text-[#172033] transition-colors"
              >
                Public Site <ExternalLink className="w-3 h-3 text-[#64748B]" strokeWidth={1.75} />
              </Link>
            )}
            <div className="h-6 w-px bg-[#E2E8F0]" />
            <div className="flex items-center gap-2.5 pl-1">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#091442] to-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user?.name)}
              </div>
              <div className="hidden xl:block leading-tight max-w-[140px]">
                <div className="text-xs font-bold text-[#172033] truncate">{user?.name}</div>
                <div className="text-[11px] text-[#64748B] truncate">{user?.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign Out"
                aria-label="Sign out"
                className="p-2 rounded-full border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#64748B] hover:text-[#991B1B] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile App Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md text-[#172033] px-3.5 pt-[env(safe-area-inset-top)] min-h-[56px] flex items-center justify-between gap-2 border-b border-[#E2E8F0]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl hover:bg-[#F1F5F9] shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#172033]"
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
          <NotificationBell variant="light" />
          <PwaHeaderInstallButton />
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-xl hover:bg-[#FEF2F2] text-[#64748B] hover:text-[#991B1B] min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-xs bg-[#091442] text-white h-full z-10 shadow-[0_12px_32px_rgba(15,23,42,0.28)] pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-200 hover:bg-white/10"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <MobileDrawerContent />
          </aside>
        </div>
      )}

      {/* Desktop Body: Slim V14 Left Icon Rail + Main Bento Canvas */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        <aside
          aria-label="Quick icon navigation"
          className="hidden lg:flex flex-col items-center justify-between w-[68px] shrink-0 py-5 px-2"
        >
          <div className="sticky top-20 flex flex-col items-center gap-2 w-full">
            <div className="flex flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 ${
                        isActive
                          ? 'bg-[#172033] text-white shadow-[0_4px_12px_rgba(23,32,51,0.2)]'
                          : 'text-[#64748B] hover:text-[#991B1B] hover:bg-[#F8FAFC]'
                      }`
                    }
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                  </NavLink>
                );
              })}
            </div>

            <div className="flex flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] mt-2">
              <NavLink
                to="/change-password"
                title="Change Password"
                aria-label="Change Password"
                className={({ isActive }) =>
                  `w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-150 ${
                    isActive
                      ? 'bg-[#172033] text-white'
                      : 'text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC]'
                  }`
                }
              >
                <KeyRound className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </NavLink>
              {!isStandalone && (
                <Link
                  to="/"
                  title="Public NSS Portal"
                  aria-label="Public NSS Portal"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[#64748B] hover:text-[#172033] hover:bg-[#F8FAFC] transition-colors"
                >
                  <ExternalLink className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </Link>
              )}
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:py-6 lg:pr-7 lg:pl-2 pb-24 lg:pb-8 space-y-5">
          <PwaInstallBanner />
          <PushEnableBanner />
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="App bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-colors ${
                    isActive ? 'text-[#991B1B]' : 'text-[#64748B] hover:text-[#172033]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold text-[#64748B] hover:text-[#172033] cursor-pointer"
          >
            <Menu className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
