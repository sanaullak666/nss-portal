import { Link } from 'react-router-dom';
import { Award, CalendarDays, QrCode, UserCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function VolunteerDashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#0F1F5C] to-[#172E7C] text-white rounded-2xl p-6 shadow-md">
        <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
          NSS Volunteer {user?.unit_number ? `• ${user.unit_number}` : ''}
        </div>
        <h1 className="text-2xl font-extrabold mt-1">Welcome, {user?.name}</h1>
        <p className="text-sm text-blue-100 mt-1">
          View your NSS hours progress, upcoming events, QR check-in, and certificates.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/volunteer/events"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <CalendarDays className="w-7 h-7 text-[#0F1F5C] mb-3" />
          <div className="font-bold text-slate-900">Upcoming Events</div>
          <div className="text-xs text-slate-500 mt-1">Browse &amp; sign up for NSS activities</div>
        </Link>
        <Link
          to="/volunteer/checkin"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <QrCode className="w-7 h-7 text-emerald-600 mb-3" />
          <div className="font-bold text-slate-900">QR Check-in</div>
          <div className="text-xs text-slate-500 mt-1">Scan live event QR or enter 6-digit code</div>
        </Link>
        <Link
          to="/volunteer/certificates"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <Award className="w-7 h-7 text-amber-600 mb-3" />
          <div className="font-bold text-slate-900">Certificates</div>
          <div className="text-xs text-slate-500 mt-1">Download event &amp; completion certificates</div>
        </Link>
        <Link
          to="/volunteer/profile"
          className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm hover:border-[#0F1F5C] transition"
        >
          <UserCircle className="w-7 h-7 text-sky-600 mb-3" />
          <div className="font-bold text-slate-900">My Profile</div>
          <div className="text-xs text-slate-500 mt-1">View and update contact details</div>
        </Link>
      </div>
    </div>
  );
}
