import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { getHomePathForRole, useAuth } from '../context/AuthContext';

export default function ForbiddenPage() {
  const { user } = useAuth();
  const backPath = user ? getHomePathForRole(user.role) : '/';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C]">403 — Access Denied</h1>
        <p className="text-sm text-slate-600 mt-2 mb-6">
          You do not have permission to access this page with your current role.
        </p>
        <Link
          to={backPath}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F1F5C] text-white text-sm font-bold"
        >
          <ArrowLeft className="w-4 h-4" /> Return to My Dashboard
        </Link>
      </div>
    </div>
  );
}
