import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(17,24,39,0.05)] border border-[#111827]/10 p-8">
        <div className="text-5xl font-mono font-semibold tabular-nums text-[#0F1F5C] mb-2">404</div>
        <h1 className="text-xl font-semibold text-[#111827] mb-2">Page Not Found</h1>
        <p className="text-sm text-[#4B5565] mb-6">
          The page you are looking for does not exist or has been moved
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium transition-colors duration-150"
          >
            <Home className="w-4 h-4" strokeWidth={1.5} /> Registration Form
          </Link>
          <Link
            to="/track-registration"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#111827]/15 text-[#4B5565] hover:bg-[#ECEFF4] text-sm font-medium transition-colors duration-150"
          >
            <Search className="w-4 h-4" strokeWidth={1.5} /> Track Status
          </Link>
        </div>
      </div>
    </div>
  );
}
