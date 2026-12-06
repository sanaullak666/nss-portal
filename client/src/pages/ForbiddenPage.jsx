import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';

export default function ForbiddenPage() {
  const { user } = useAuth();
  const backPath = user ? getHomePathForRole(user.role) : '/';

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_1px_2px_rgba(17,24,39,0.05)] border border-[#111827]/10 p-8 text-center">
        <div className="w-12 h-12 mx-auto rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h1 className="text-2xl font-semibold text-[#111827]">403 — Access Denied</h1>
        <p className="text-sm text-[#4B5565] mt-2 mb-6">
          You do not have permission to access this page with your current role
        </p>
        <Link
          to={backPath}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium transition-colors duration-150"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
