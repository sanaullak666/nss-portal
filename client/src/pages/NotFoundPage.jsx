import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-8">
        <div className="text-6xl font-black text-[#0F1F5C] mb-2">404</div>
        <h1 className="text-xl font-extrabold text-slate-900 mb-2">Page Not Found</h1>
        <p className="text-sm text-slate-600 mb-6">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F1F5C] text-white text-sm font-bold"
          >
            <Home className="w-4 h-4" /> Registration Form
          </Link>
          <Link
            to="/track-registration"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
          >
            <Search className="w-4 h-4" /> Track Status
          </Link>
        </div>
      </div>
    </div>
  );
}
