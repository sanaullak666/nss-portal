import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckSquare,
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
      { to: '/admin/certificates', label: 'Certificates', icon: Award },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone }
    ];
  }
  if (role === 'coordinator') {
    return [
      { to: '/coordinator/dashboard', label: 'Unit Dashboard', icon: BarChart3 },
      { to: '/coordinator/applicants', label: 'Unit Applicants', icon: CheckSquare },
      { to: '/coordinator/events', label: 'Unit Events', icon: CalendarDays },
      { to: '/coordinator/certificates', label: 'Certificates', icon: Award },
      { to: '/coordinator/announcements', label: 'Unit Announcements', icon: Megaphone }
    ];
  }
  return [
    { to: '/volunteer/dashboard', label: 'My Dashboard', icon: BarChart3 },
    { to: '/volunteer/events', label: 'Events & Sign Up', icon: CalendarDays },
    { to: '/volunteer/checkin', label: 'QR Attendance', icon: QrCode },
    { to: '/volunteer/certificates', label: 'My Certificates', icon: Award },
    { to: '/volunteer/profile', label: 'My Profile', icon: UserCircle }
  ];
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
      isActive
        ? 'bg-amber-400 text-[#0F1F5C] shadow-sm'
        : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-blue-900/60 flex items-center gap-3">
        <div className="flex items-center gap-1 bg-white p-1 rounded-lg shrink-0">
          <img src="/images/pondilogo.png" alt="PU" className="h-7 w-auto" />
          <img src="/images/nsslogo.jpg" alt="NSS" className="h-7 w-7 rounded-full" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-white truncate">PU NSS Portal</div>
          <div className="text-[11px] uppercase tracking-wider text-amber-300 font-bold">
            {user?.role}
            {user?.unit_number ? ` • ${user.unit_number}` : ''}
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={linkClass}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-blue-900/60 space-y-1.5">
        <div className="px-3 py-2 rounded-lg bg-white/5 text-xs">
          <div className="font-bold text-white truncate">{user?.name}</div>
          <div className="text-slate-300 truncate">{user?.email}</div>
        </div>
        <NavLink
          to="/change-password"
          className={linkClass}
          onClick={() => setSidebarOpen(false)}
        >
          <KeyRound className="w-4 h-4 shrink-0" />
          <span>Change Password</span>
        </NavLink>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-200 hover:bg-red-500/20 hover:text-white transition cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-[#0F1F5C] text-white shrink-0 shadow-xl">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-72 max-w-[80vw] bg-[#0F1F5C] text-white h-full z-10 shadow-2xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 bg-[#0F1F5C] text-white px-4 h-14 flex items-center justify-between shadow">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-white/10"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm truncate">
            PU NSS ({user?.role?.toUpperCase()}
            {user?.unit_number ? ` - ${user.unit_number}` : ''})
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg hover:bg-white/10 text-red-200"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
