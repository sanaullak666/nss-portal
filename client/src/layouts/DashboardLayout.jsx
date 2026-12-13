import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bot,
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

function getNavItems(role) {
  if (role === 'admin') {
    return [
      { to: '/admin/dashboard', label: 'Analytics Dashboard', icon: BarChart3 },
      { to: '/admin/applicants', label: 'Applicants & Selection', icon: CheckSquare },
      { to: '/admin/coordinators', label: 'Unit Coordinators', icon: Users },
      { to: '/admin/events', label: 'Events Overview', icon: CalendarDays },
      { to: '/admin/attendance-report', label: 'Attendance Report', icon: ClipboardCheck },
      { to: '/admin/ai-assistant', label: 'NSS AI Assistant', icon: Bot },
      { to: '/admin/od', label: 'OD Management', icon: FileCheck2 },
      { to: '/admin/certificates', label: 'Certificates', icon: Award },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone }
    ];
  }
  if (role === 'coordinator') {
    return [
      { to: '/coordinator/dashboard', label: 'Unit Dashboard', icon: BarChart3 },
      { to: '/coordinator/applicants', label: 'Unit Applicants', icon: CheckSquare },
      { to: '/coordinator/events', label: 'Unit Events', icon: CalendarDays },
      { to: '/coordinator/attendance-report', label: 'Attendance Report', icon: ClipboardCheck },
      { to: '/coordinator/certificates', label: 'Certificates', icon: Award },
      { to: '/coordinator/announcements', label: 'Unit Announcements', icon: Megaphone }
    ];
  }
  return [
    { to: '/volunteer/dashboard', label: 'My Dashboard', icon: BarChart3 },
    { to: '/volunteer/events', label: 'Events & Sign Up', icon: CalendarDays },
    { to: '/volunteer/checkin', label: 'QR Attendance', icon: QrCode },
    { to: '/volunteer/attendance-report', label: 'Attendance Report', icon: ClipboardCheck },
    { to: '/volunteer/od', label: 'On-Duty (OD)', icon: FileCheck2 },
    { to: '/volunteer/certificates', label: 'My Certificates', icon: Award },
    { to: '/volunteer/profile', label: 'My Profile', icon: UserCircle }
  ];
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItems(user?.role);
  const activeNav = navItems.find((item) => location.pathname.startsWith(item.to));
  const contextTitle = location.pathname.includes('/live')
    ? 'Live Event Attendance'
    : activeNav?.label || `${user?.role === 'admin' ? 'Administrator' : user?.role === 'coordinator' ? 'Unit Coordinator' : 'Volunteer'} Portal`;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-2.5 h-10 px-3 rounded-lg text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-white/[0.14] text-white border-l-2 border-amber-300'
        : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
    }`;

  const roleLabel =
    user?.role === 'admin'
      ? 'Administrator'
      : user?.role === 'coordinator'
      ? 'Unit Coordinator'
      : 'Volunteer';

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-white/10 flex items-center gap-3">
        <div className="flex items-center gap-1 bg-white p-1 rounded-md shrink-0">
          <img src="/images/pondilogo.png" alt="PU" className="h-6 w-auto" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-6 w-6 rounded-full" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">PU NSS Portal</div>
          <div className="text-xs text-slate-300 truncate">
            {roleLabel}
            {user?.unit_number ? ` · ${user.unit_number}` : ''}
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        <div className="px-3 pt-1 pb-2 text-[10px] font-semibold tracking-wider uppercase text-slate-400">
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
          className="w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors duration-150 cursor-pointer"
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
          <aside className="relative w-72 max-w-xs bg-[#091442] text-white h-full z-10 shadow-[0_12px_32px_rgba(15,23,42,0.28)]">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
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
        {/* Desktop Top Context Bar */}
        <header className="hidden lg:flex sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-8 items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-[#64748B] min-w-0">
            <span className="font-medium text-[#475569]">Pondicherry University NSS</span>
            <span>/</span>
            <span className="font-semibold text-[#0F172A] truncate">
              {contextTitle}
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold">
              {roleLabel}
              {user?.unit_number ? ` · ${user.unit_number}` : ''}
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white text-xs font-semibold text-[#0F172A] transition-colors"
            >
              Public Portal <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" strokeWidth={1.5} />
            </Link>
          </div>
        </header>

        <header className="lg:hidden sticky top-0 z-30 bg-[#091442] text-white px-4 h-14 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <span className="font-medium text-sm truncate">
            PU NSS &middot; {roleLabel}
            {user?.unit_number ? ` · ${user.unit_number}` : ''}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg hover:bg-white/10 text-red-200"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
