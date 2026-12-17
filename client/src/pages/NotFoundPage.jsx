import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-8">
        <div className="text-5xl font-mono font-bold tabular-nums text-[#991B1B] mb-2">404</div>
        <h1 className="text-xl font-bold text-[#172033] mb-2">Page Not Found</h1>
        <p className="text-sm text-[#475569] mb-6">
          The page you are looking for does not exist or has been moved
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-sm font-semibold transition-colors duration-150 shadow-sm"
          >
            <Home className="w-4 h-4" strokeWidth={1.5} /> PU NSS Home
          </Link>
          <Link
            to="/track-registration"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#E2E8F0] text-[#172033] hover:bg-[#F8FAFC] text-sm font-semibold transition-colors duration-150"
          >
            <Search className="w-4 h-4" strokeWidth={1.5} /> Track Status
          </Link>
        </div>
      </div>
    </div>
  );
}
