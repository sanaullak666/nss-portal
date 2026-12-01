import { Link } from 'react-router-dom';
import { Award, CalendarDays, CheckSquare, Megaphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function CoordinatorDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
          Unit Coordinator &bull; {user?.unit_number}
        </div>
        <h1 className="text-2xl font-extrabold mt-1">Welcome, {user?.name}</h1>
        <p className="text-sm text-blue-100 mt-1">
          Manage {user?.unit_number} applicants, events, attendance verification, and unit
          certificates.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/coordinator/applicants"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <CheckSquare className="w-7 h-7 text-emerald-600 mb-3" />
          <div className="font-bold text-slate-900">Unit Applicants</div>
          <div className="text-xs text-slate-500 mt-1">Review &amp; select {user?.unit_number} applicants</div>
        </Link>
        <Link
          to="/coordinator/events"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <CalendarDays className="w-7 h-7 text-[#0F1F5C] mb-3" />
          <div className="font-bold text-slate-900">Unit Events</div>
          <div className="text-xs text-slate-500 mt-1">Create events, approve signups, live QR</div>
        </Link>
        <Link
          to="/coordinator/certificates"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <Award className="w-7 h-7 text-amber-600 mb-3" />
          <div className="font-bold text-slate-900">Certificates</div>
          <div className="text-xs text-slate-500 mt-1">Issue and email unit certificates</div>
        </Link>
        <Link
          to="/coordinator/announcements"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <Megaphone className="w-7 h-7 text-red-600 mb-3" />
          <div className="font-bold text-slate-900">Unit Announcements</div>
          <div className="text-xs text-slate-500 mt-1">Send updates to {user?.unit_number} volunteers</div>
        </Link>
      </div>
    </div>
  );
}
