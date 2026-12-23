import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Home, FileText, Search, ShieldCheck } from 'lucide-react';
import { PwaHeaderInstallButton, PwaOfflineNotice } from '../components/pwa/PwaInstallControl';
import { LiquidNavbar } from '@/components/ui/liquid-glass-navbar';

const PUBLIC_NAV_ITEMS = [
  {
    to: '/',
    label: 'Home',
    icon: <Home className="w-4 h-4" strokeWidth={1.75} />,
    fx: 'glow'
  },
  {
    to: '/register',
    label: 'Register',
    icon: <FileText className="w-4 h-4" strokeWidth={1.75} />,
    fx: 'pop'
  },
  {
    to: '/track-registration',
    label: 'Track Status',
    icon: <Search className="w-4 h-4" strokeWidth={1.75} />,
    fx: 'wave'
  }
];

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const activeNavIndex = PUBLIC_NAV_ITEMS.findIndex((item) =>
    item.to === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(item.to)
  );

  const mobileNavClass = ({ isActive }) =>
    `inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-[#172033] text-white'
        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#172033]'
    }`;

  return (
    <div className="min-h-dvh flex flex-col bg-[#F4F6FA] text-[#172033]">
      <header className="sticky top-0 z-[var(--z-header)] bg-white/90 backdrop-blur-xl border-b border-[#E2E8F0]">
        <PwaOfflineNotice />
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-3">
            <Link to="/" className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <img
                  src="/images/pondilogo.png"
                  alt="Pondicherry University"
                  className="h-8 w-auto object-contain rounded-lg border border-[#E2E8F0] p-0.5 bg-white"
                />
                <img
                  src="/images/nsslogo.jpg"
                  alt="NSS Logo"
                  className="h-8 w-8 rounded-full object-contain border border-[#E2E8F0] bg-white"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold tracking-tight leading-tight text-[#172033] truncate">
                  Pondicherry University NSS
                </div>
                <div className="text-[12px] font-medium text-[#64748B] truncate">
                  Volunteer Management System &middot; Not Me, But You
                </div>
              </div>
            </Link>

            <div className="hidden md:flex items-center">
              <LiquidNavbar
                tone="light"
                compact={false}
                sound={false}
                active={activeNavIndex}
                items={PUBLIC_NAV_ITEMS}
                onChange={(_, item) => {
                  if (item?.to) navigate(item.to);
                }}
              />
            </div>

            <div className="hidden md:flex items-center gap-2 shrink-0">
              <PwaHeaderInstallButton />
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-full text-[14px] font-semibold transition-colors duration-150 whitespace-nowrap ${
                    isActive
                      ? 'bg-[#991B1B] text-white'
                      : 'bg-[#172033] text-white hover:bg-[#091442]'
                  }`
                }
              >
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                Portal Login
              </NavLink>
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-xl text-[#475569] hover:bg-[#F8FAFC] transition-colors duration-150"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          </div>

          {mobileOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-[#E2E8F0] flex flex-col gap-1">
              <NavLink to="/" end className={mobileNavClass} onClick={() => setMobileOpen(false)}>
                <Home className="w-4 h-4" strokeWidth={1.5} />
                Home
              </NavLink>
              <NavLink to="/register" className={mobileNavClass} onClick={() => setMobileOpen(false)}>
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Register
              </NavLink>
              <NavLink
                to="/track-registration"
                className={mobileNavClass}
                onClick={() => setMobileOpen(false)}
              >
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Track Status
              </NavLink>
              <div className="pt-2 flex flex-col gap-2">
                <PwaHeaderInstallButton />
                <NavLink
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#172033] text-white text-sm font-semibold"
                  onClick={() => setMobileOpen(false)}
                >
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                  Portal Login
                </NavLink>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-white border-t border-[#E2E8F0] py-6 px-4 text-center text-xs text-[#64748B]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            &copy; {new Date().getFullYear()} National Service Scheme (NSS), Pondicherry University, Kalapet, Puducherry - 605014.
          </div>
          <div className="text-[#475569] font-medium">All Rights Reserved &middot; PU NSS Portal</div>
        </div>
      </footer>
    </div>
  );
}
