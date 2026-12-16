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
      { to: '/admin/dashboard', label: 'Analytics Dashboard', shortLabel: 'Home', icon: BarChart3 },
      { to: '/admin/applicants', label: 'Applicants & Selection', shortLabel: 'Applicants', icon: CheckSquare },
      { to: '/admin/coordinators', label: 'Unit Leaders', shortLabel: 'Leaders', icon: Users },
      { to: '/admin/events', label: 'Events Overview', shortLabel: 'Events', icon: CalendarDays },
      { to: '/admin/attendance-report', label: 'Attendance Report', shortLabel: 'Reports', icon: ClipboardCheck },
      { to: '/admin/od', label: 'OD Management', shortLabel: 'OD', icon: FileCheck2 },
      { to: '/admin/certificates', label: 'Certificates', shortLabel: 'Certs', icon: Award },
      { to: '/admin/announcements', label: 'Announcements', shortLabel: 'Notices', icon: Megaphone }
    ];
  }
  if (role === 'coordinator') {
    return [
      { to: '/coordinator/dashboard', label: 'Unit Dashboard', shortLabel: 'Home', icon: BarChart3 },
      { to: '/coordinator/applicants', label: 'Unit Applicants', shortLabel: 'Applicants', icon: CheckSquare },
      { to: '/coordinator/events', label: 'Unit Events', shortLabel: 'Events', icon: CalendarDays },
      { to: '/coordinator/attendance-report', label: 'Attendance Report', shortLabel: 'Reports', icon: ClipboardCheck },
      { to: '/coordinator/certificates', label: 'Certificates', shortLabel: 'Certs', icon: Award },
      { to: '/coordinator/announcements', label: 'Unit Announcements', shortLabel: 'Notices', icon: Megaphone }
    ];
  }
  return [
    { to: '/volunteer/dashboard', label: 'My Dashboard', shortLabel: 'Home', icon: BarChart3 },
    { to: '/volunteer/events', label: 'Events & Sign Up', shortLabel: 'Events', icon: CalendarDays },
    { to: '/volunteer/checkin', label: 'QR Attendance', shortLabel: 'Check-In', icon: QrCode },
    { to: '/volunteer/attendance-report', label: 'Attendance Report', shortLabel: 'Report', icon: ClipboardCheck },
    { to: '/volunteer/od', label: 'On-Duty (OD)', shortLabel: 'OD', icon: FileCheck2 },
    { to: '/volunteer/certificates', label: 'My Certificates', shortLabel: 'Certs', icon: Award },
    { to: '/volunteer/profile', label: 'My Profile', shortLabel: 'Profile', icon: UserCircle }
  ];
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

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2.5 h-10 px-3 rounded-lg text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-white/[0.16] text-white border-l-2 border-amber-300'
        : 'text-slate-200/90 hover:bg-white/[0.08] hover:text-white'
    }`;

  const SidebarContent = () => (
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
              className={linkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="w-4 h-4 shrink-0 opacity-85" strokeWidth={1.5} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <div className="px-3 py-2 rounded-lg bg-white/5 text-xs mb-1">
          <div className="font-medium text-white truncate">{user?.name}</div>
          <div className="text-slate-300 truncate">{user?.email}</div>
        </div>
        <NavLink
          to="/change-password"
          className={linkClass}
          onClick={() => setSidebarOpen(false)}
        >
          <KeyRound className="w-4 h-4 shrink-0 opacity-85" strokeWidth={1.5} />
          <span>Change Password</span>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 h-10 px-3 rounded-lg text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors duration-150 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-[#091442] text-white shrink-0 border-r border-white/10">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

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
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <PwaOfflineNotice />

        {/* Desktop Top Context Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-8 items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0">
            <span className="font-semibold text-[#172033]">Pondicherry University · {NSS_PU_APP.appName}</span>
            <span>/</span>
            <span className="font-semibold text-[#0F172A] truncate">
              {contextTitle}
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell variant="light" />
            <PwaHeaderInstallButton />
            <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] text-xs font-semibold">
              {roleLabel}
              {user?.unit_number ? ` · ${user.unit_number}` : ''}
            </span>
            {!isStandalone && (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#0F172A] transition-colors"
              >
                Public Portal <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" strokeWidth={1.5} />
              </Link>
            )}
          </div>
        </header>

        {/* Mobile App Header */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#091442] text-white px-3.5 pt-[env(safe-area-inset-top)] min-h-[56px] flex items-center justify-between gap-2 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg hover:bg-white/10 shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <img src={NSS_PU_APP.icon} alt={NSS_PU_APP.appName} className="w-7 h-7 rounded-lg bg-white shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate leading-tight">
                {NSS_PU_APP.appName} &middot; {roleLabel}
              </div>
              <div className="text-[11px] text-slate-300 truncate leading-tight">
                {user?.unit_number ? `${user.unit_number} · ` : ''}
                {contextTitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <NotificationBell variant="dark" />
            <PwaHeaderInstallButton />
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg hover:bg-white/10 text-red-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto space-y-4">
          <PwaInstallBanner />
          <PushEnableBanner />
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="App bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#E2E8F0] pb-[env(safe-area-inset-bottom)]"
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
    </div>
  );
}
