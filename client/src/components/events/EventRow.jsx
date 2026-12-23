import { Link } from 'react-router-dom';
import {
  Clock,
  Edit3,
  Layers,
  MapPin,
  QrCode,
  ShieldCheck,
  Trash2,
  Users
} from 'lucide-react';
import ModernSelect from '../ui/ModernSelect';

function getTodayIstYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function getDateTileAndCountdown(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(String(ymd))) {
    return { day: '--', month: '---', countdown: null };
  }
  const [y, m, d] = String(ymd).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
    .format(dt)
    .toUpperCase();
  const day = String(d).padStart(2, '0');

  const todayYmd = getTodayIstYmd();
  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const diffDays = Math.round((Date.UTC(y, m - 1, d) - todayUtc) / 86400000);

  let countdown = null;
  if (diffDays === 0) countdown = 'Today';
  else if (diffDays === 1) countdown = 'Tomorrow';
  else if (diffDays > 1) countdown = `In ${diffDays} days`;

  return { day, month, countdown };
}

export default function EventRow({
  event,
  statuses = [],
  rolePrefix = '/admin',
  onStatusChange,
  onOpenSignups,
  onEdit,
  onDelete
}) {
  const { day, month, countdown } = getDateTileAndCountdown(event.event_date);
  const isActive = ['open', 'live', 'scheduled'].includes(event.status);

  return (
    <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] hover:border-violet-200 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      {/* Left + Middle: Date Tile & Event Details */}
      <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1">
        {/* Square Rounded Date Tile */}
        <div
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shrink-0 flex flex-col items-center justify-center border ${
            isActive
              ? 'bg-violet-50 border-violet-200 text-violet-700'
              : 'bg-slate-100 border-slate-200 text-slate-500'
          }`}
        >
          <span className="text-[10px] font-bold tracking-wider uppercase leading-none">
            {month}
          </span>
          <span className="text-xl sm:text-2xl font-bold tabular-nums leading-tight mt-0.5">
            {day}
          </span>
        </div>

        {/* Middle Details */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-[#0F172A] truncate">
              {event.title}
            </h2>

            {countdown && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  countdown === 'Today'
                    ? 'bg-violet-100 text-violet-800 border border-violet-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {countdown}
              </span>
            )}

            {event.status === 'live' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Live
              </span>
            )}

            {event.geofence_enabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" strokeWidth={1.8} />
                {event.geofence_radius_m || 150}m
              </span>
            )}
          </div>

          {event.description && (
            <p className="text-xs sm:text-sm text-[#475569] truncate">
              {event.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-[#64748B] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.start_time} - {event.end_time}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.venue}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-violet-700">
              <Layers className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.unit_number || 'ALL UNITS'}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      {event.canManage && (
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => onOpenSignups(event)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] lg:min-h-[36px] rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-violet-50 hover:border-violet-200 hover:text-violet-800 text-[#0F172A] text-xs font-semibold cursor-pointer transition-colors tabular-nums"
          >
            <Users className="w-3.5 h-3.5 text-violet-600" strokeWidth={1.6} />
            <span>
              {event.approved_signups}/{event.approved_signups + event.pending_signups} Signups
            </span>
          </button>

          <div className="min-w-[130px] lg:min-w-0 lg:w-[114px]">
            <ModernSelect
              size="sm"
              align="right"
              popoverMinWidth
              value={event.status}
              onChange={(e) => onStatusChange(event, e.target.value)}
              options={statuses.map((st) => ({
                value: st,
                label: st.charAt(0).toUpperCase() + st.slice(1)
              }))}
            />
          </div>

          <Link
            to={`${rolePrefix}/events/${event.id}/live`}
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] lg:min-h-[36px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold transition-colors"
          >
            <QrCode className="w-3.5 h-3.5" strokeWidth={1.6} />
            Live &amp; Attendance
          </Link>

          <button
            type="button"
            onClick={() => onEdit(event)}
            aria-label={`Edit ${event.title}`}
            title="Edit"
            className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-full border border-[#E2E8F0] text-[#475569] hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200 cursor-pointer transition-colors"
          >
            <Edit3 className="w-4 h-4" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => onDelete(event)}
            aria-label={`Delete ${event.title}`}
            title="Delete"
            className="min-w-[44px] min-h-[44px] lg:min-w-[36px] lg:min-h-[36px] flex items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}
