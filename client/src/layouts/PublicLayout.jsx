import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X, Home, FileText, Search, ShieldCheck } from 'lucide-react';
import { PwaHeaderInstallButton, PwaOfflineNotice } from '../components/pwa/PwaInstallControl';

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-[#EEF2FF] text-[#0F1F5C]'
        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA] text-[#0F172A]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <PwaOfflineNotice />
        <div className="h-[3px] w-full bg-[#0F1F5C]" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0">
                <img
                  src="/images/pondilogo.png"
                  alt="Pondicherry University"
                  className="h-8 w-auto object-contain rounded-md border border-[#E2E8F0] p-0.5 bg-white"
                />
                <img
                  src="/images/nsslogo.jpg"
                  alt="NSS Logo"
                  className="h-8 w-8 rounded-full object-contain border border-[#E2E8F0] bg-white"
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-semibold tracking-tight leading-tight text-[#0F172A] truncate">
                  Pondicherry University NSS
                </div>
                <div className="text-xs text-[#64748B] truncate">
                  Volunteer Management System &middot; Not Me, But You
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1.5">
              <NavLink to="/" end className={navLinkClass}>
                <Home className="w-4 h-4" strokeWidth={1.5} />
                Home
              </NavLink>
              <NavLink to="/register" className={navLinkClass}>
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Register
              </NavLink>
              <NavLink to="/track-registration" className={navLinkClass}>
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Track Status
              </NavLink>
              <PwaHeaderInstallButton />
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#091442] text-white'
                      : 'bg-[#0F1F5C] text-white hover:bg-[#172E7C]'
                  }`
                }
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                Portal Login
              </NavLink>
            </nav>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg text-[#475569] hover:bg-[#F8FAFC] transition-colors duration-150"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          </div>

          {mobileOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-[#E2E8F0] flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <Home className="w-4 h-4" strokeWidth={1.5} />
                Home
              </NavLink>
              <NavLink to="/register" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Register
              </NavLink>
              <NavLink
                to="/track-registration"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Track Status
              </NavLink>
              <NavLink
                to="/login"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-[#0F1F5C] text-white hover:bg-[#172E7C] transition-colors duration-150"
                onClick={() => setMobileOpen(false)}
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                Portal Login
              </NavLink>
              <div className="pt-1">
                <PwaHeaderInstallButton />
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-white text-[#475565] border-t border-[#E2E8F0] py-6 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="text-center sm:text-left">
            <span className="font-medium text-[#0F172A]">National Service Scheme (NSS)</span> &middot;
            Pondicherry University, Kalapet, Puducherry 605014
          </div>
          <div className="text-[#64748B]">
            &copy; {new Date().getFullYear()} Pondicherry University NSS Wing
          </div>
        </div>
      </footer>
    </div>
  );
}
