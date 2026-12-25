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
import { Button } from '@/components/ui/button';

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
          <span className="text-[12px] font-medium tracking-wider uppercase leading-none">
            {month}
          </span>
          <span className="text-[22px] sm:text-[24px] font-bold tabular-nums leading-tight mt-0.5">
            {day}
          </span>
        </div>

        {/* Middle Details */}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-semibold text-[#0F172A] truncate">
              {event.title}
            </h2>

            {countdown && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-medium ${
                  countdown === 'Today'
                    ? 'bg-violet-100 text-violet-800 border border-violet-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {countdown}
              </span>
            )}

            {event.status === 'live' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[13px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                Live
              </span>
            )}

            {event.geofence_enabled && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium">
                <ShieldCheck className="w-3 h-3" strokeWidth={1.8} />
                {event.geofence_radius_m || 150}m
              </span>
            )}

            {event.is_special && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[13px] font-medium">
                Special programme
              </span>
            )}
          </div>

          {event.description && (
            <p className="text-[15px] font-normal text-[#475569] truncate">
              {event.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[13px] font-medium text-[#64748B] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.start_time} - {event.end_time}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.venue}
            </span>
            <span className="inline-flex items-center gap-1.5 text-violet-700">
              <Layers className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              {event.unit_number || 'ALL UNITS'}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      {event.canManage && (
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#E2E8F0]">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenSignups(event)}
            className="gap-1.5 tabular-nums"
          >
            <Users className="w-3.5 h-3.5 text-violet-600" strokeWidth={1.6} />
            <span>
              {event.approved_signups}/{event.approved_signups + event.pending_signups} Signups
            </span>
          </Button>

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

          <Button asChild variant="primary" size="sm" className="gap-1.5">
            <Link to={`${rolePrefix}/events/${event.id}/live`}>
              <QrCode className="w-3.5 h-3.5" strokeWidth={1.6} />
              Live &amp; Attendance
            </Link>
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={() => onEdit(event)}
            aria-label={`Edit ${event.title}`}
            title="Edit"
          >
            <Edit3 className="w-4 h-4" strokeWidth={1.5} />
          </Button>

          <Button
            type="button"
            variant="danger"
            size="icon"
            onClick={() => onDelete(event)}
            aria-label={`Delete ${event.title}`}
            title="Delete"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </Button>
        </div>
      )}
    </div>
  );
}
