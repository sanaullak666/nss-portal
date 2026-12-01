import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X, FileText, Search, ShieldCheck } from 'lucide-react';

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-white/15 text-amber-300'
        : 'text-slate-100 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 via-blue-50/40 to-amber-50/30">
      <header className="sticky top-0 z-40 bg-[#0F1F5C] text-white shadow-md border-b border-blue-900/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0 bg-white/95 px-2 py-1 rounded-lg shadow-sm">
                <img
                  src="/images/pondilogo.png"
                  alt="Pondicherry University"
                  className="h-8 w-auto object-contain"
                />
                <img
                  src="/images/nsslogo.jpg"
                  alt="NSS Logo"
                  className="h-8 w-8 rounded-full object-contain"
                />
              </div>
              <div className="truncate">
                <div className="text-sm sm:text-base font-extrabold tracking-tight leading-tight">
                  Pondicherry University NSS
                </div>
                <div className="text-[11px] text-amber-300 font-semibold tracking-wide uppercase">
                  Not Me, But You
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-2">
              <NavLink to="/" end className={navLinkClass}>
                <FileText className="w-4 h-4" />
                Register
              </NavLink>
              <NavLink to="/track-registration" className={navLinkClass}>
                <Search className="w-4 h-4" />
                Track Status
              </NavLink>
              <NavLink to="/login" className={navLinkClass}>
                <ShieldCheck className="w-4 h-4" />
                Portal Login
              </NavLink>
            </nav>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg text-slate-100 hover:bg-white/10"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

          {mobileOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-white/10 flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <FileText className="w-4 h-4" />
                Register
              </NavLink>
              <NavLink
                to="/track-registration"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <Search className="w-4 h-4" />
                Track Status
              </NavLink>
              <NavLink to="/login" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <ShieldCheck className="w-4 h-4" />
                Portal Login
              </NavLink>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-[#0F1F5C] text-slate-300 border-t border-blue-900/50 py-6 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="text-center sm:text-left">
            <span className="font-semibold text-white">National Service Scheme (NSS)</span> •
            Pondicherry University, Kalapet, Puducherry - 605014
          </div>
          <div className="text-slate-400">
            &copy; {new Date().getFullYear()} PU NSS Wing. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
