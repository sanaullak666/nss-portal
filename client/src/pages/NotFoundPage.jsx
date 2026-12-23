import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center">
      <div className="bg-white rounded-2xl shadow-[0_12px_32px_-4px_rgba(15,23,42,0.08)] border border-[#E2E8F0] p-8">
        <div className="text-5xl font-bold tabular-nums text-[#991B1B] mb-2">404</div>
        <h1 className="text-[28px] sm:text-[32px] font-bold text-[#172033] mb-2">Page Not Found</h1>
        <p className="text-[15px] text-[#475569] mb-6">
          The page you are looking for does not exist or has been moved
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Button asChild variant="primary" size="md" className="gap-2">
            <Link to="/">
              <Home className="w-4 h-4" strokeWidth={1.5} /> PU NSS Home
            </Link>
          </Button>
          <Button asChild variant="secondary" size="md" className="gap-2">
            <Link to="/track-registration">
              <Search className="w-4 h-4" strokeWidth={1.5} /> Track Status
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
