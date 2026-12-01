import { Link } from 'react-router-dom';
import { Users, CheckSquare, CalendarDays, Megaphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AdminDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
          System Administrator
        </div>
        <h1 className="text-2xl font-extrabold mt-1">Welcome, {user?.name}</h1>
        <p className="text-sm text-blue-100 mt-1">
          Manage NSS unit coordinators, registrations, events, certificates, and university-wide
          announcements.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/admin/coordinators"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <Users className="w-7 h-7 text-[#0F1F5C] mb-3" />
          <div className="font-bold text-slate-900">Unit Coordinators</div>
          <div className="text-xs text-slate-500 mt-1">Create and manage unit coordinator accounts</div>
        </Link>
        <Link
          to="/admin/applicants"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <CheckSquare className="w-7 h-7 text-emerald-600 mb-3" />
          <div className="font-bold text-slate-900">Applicants &amp; Selection</div>
          <div className="text-xs text-slate-500 mt-1">Review and select volunteers across units</div>
        </Link>
        <Link
          to="/admin/events"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <CalendarDays className="w-7 h-7 text-amber-600 mb-3" />
          <div className="font-bold text-slate-900">Events Overview</div>
          <div className="text-xs text-slate-500 mt-1">Monitor NSS unit events and attendance</div>
        </Link>
        <Link
          to="/admin/announcements"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <Megaphone className="w-7 h-7 text-red-600 mb-3" />
          <div className="font-bold text-slate-900">Announcements</div>
          <div className="text-xs text-slate-500 mt-1">Broadcast notices to all NSS volunteers</div>
        </Link>
      </div>
    </div>
  );
}
