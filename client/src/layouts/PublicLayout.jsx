import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X, FileText, Search, ShieldCheck } from 'lucide-react';

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'bg-white/15 text-white'
        : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#111827]">
      <header className="sticky top-0 z-40 bg-[#0F1F5C] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5 shrink-0 bg-white px-2 py-1 rounded-md">
                <img
                  src="/images/pondilogo.png"
                  alt="Pondicherry University"
                  className="h-7 w-auto object-contain"
                />
                <img
                  src="/images/nsslogo.jpg"
                  alt="NSS Logo"
                  className="h-7 w-7 rounded-full object-contain"
                />
              </div>
              <div className="truncate">
                <div className="text-sm sm:text-base font-semibold tracking-tight leading-tight text-white">
                  Pondicherry University NSS
                </div>
                <div className="text-xs text-slate-300">
                  Not Me, But You
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink to="/" end className={navLinkClass}>
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Register
              </NavLink>
              <NavLink to="/track-registration" className={navLinkClass}>
                <Search className="w-4 h-4" strokeWidth={1.5} />
                Track Status
              </NavLink>
              <NavLink to="/login" className={navLinkClass}>
                <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                Portal Login
              </NavLink>
            </nav>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg text-slate-200 hover:bg-white/10 transition-colors duration-150"
              aria-label="Toggle navigation"
            >
              {mobileOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
          </div>

          {mobileOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-white/10 flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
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
              <NavLink to="/login" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                Portal Login
              </NavLink>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-white text-[#4B5565] border-t border-[#111827]/10 py-6 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="text-center sm:text-left">
            <span className="font-medium text-[#111827]">National Service Scheme (NSS)</span> &middot;
            Pondicherry University, Kalapet, Puducherry 605014
          </div>
          <div className="text-[#6B7487]">
            &copy; {new Date().getFullYear()} Pondicherry University NSS Wing
          </div>
        </div>
      </footer>
    </div>
  );
}
