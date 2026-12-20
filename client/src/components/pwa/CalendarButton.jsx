import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Plus,
  Tag,
  Trash2,
  X
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import FloatingInput from '../ui/FloatingInput';
import GlassModal from '../ui/GlassModal';
import ModernDatePicker from '../ui/ModernDatePicker';
import ModernSelect from '../ui/ModernSelect';

const CATEGORY_OPTIONS = [
  { value: 'holiday', label: 'Holiday' },
  { value: 'observance', label: 'NSS / National Observance' },
  { value: 'special', label: 'Special Notice' }
];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toYMD(year, monthIdx, day) {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function CalendarHeaderButton() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState([]);
  const [holidays, setHolidays] = useState([]);

  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(
    toYMD(now.getFullYear(), now.getMonth(), now.getDate())
  );

  // Admin add holiday form: 'single' | 'range' | 'separate'
  const [showAddForm, setShowAddForm] = useState(false);
  const [dateMode, setDateMode] = useState('single');
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [holidayDate, setHolidayDate] = useState(selectedDate);
  const [endDate, setEndDate] = useState(selectedDate);
  const [separateItems, setSeparateItems] = useState([]);
  const [pendingNotify, setPendingNotify] = useState(null);
  const [notifying, setNotifying] = useState(false);
  const [category, setCategory] = useState('holiday');
  const [description, setDescription] = useState('');

  const loadCalendar = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.get('/calendar');
      setEvents(res.data?.events || []);
      setHolidays(res.data?.holidays || []);
    } catch {
      toast.error('Failed to load NSS calendar.', 'Calendar');
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    if (open) {
      loadCalendar();
    }
  }, [open, loadCalendar]);

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!ev.event_date) continue;
      if (!map[ev.event_date]) map[ev.event_date] = [];
      map[ev.event_date].push(ev);
    }
    return map;
  }, [events]);

  const holidaysByDate = useMemo(() => {
    const map = {};
    for (const h of holidays) {
      if (!h.holiday_date) continue;
      if (!map[h.holiday_date]) map[h.holiday_date] = [];
      map[h.holiday_date].push(h);
    }
    return map;
  }, [holidays]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const selectedEvents = eventsByDate[selectedDate] || [];
  const selectedHolidays = holidaysByDate[selectedDate] || [];
  const todayYMD = toYMD(now.getFullYear(), now.getMonth(), now.getDate());

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const addSeparateDate = () => {
    if (!holidayDate) return;
    setSeparateItems((prev) => {
      if (prev.some((x) => x.holiday_date === holidayDate)) return prev;
      return [
        ...prev,
        { holiday_date: holidayDate, title: title.trim() || '', category, description: description.trim() || '' }
      ].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
    });
  };

  const updateSeparateItem = (d, field, val) => {
    setSeparateItems((prev) => prev.map((x) => (x.holiday_date === d ? { ...x, [field]: val } : x)));
  };

  const removeSeparateDate = (d) => {
    setSeparateItems((prev) => prev.filter((x) => x.holiday_date !== d));
  };

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    if (dateMode === 'separate') {
      if (separateItems.length === 0) {
        toast.warning('Please add at least one date to the list.', 'Calendar');
        return;
      }
      if (separateItems.some((item) => !item.title.trim())) {
        toast.warning('Please enter a title for each added date.', 'Calendar');
        return;
      }
    } else if (!title.trim() || !holidayDate || (dateMode === 'range' && !endDate)) {
      toast.warning('Please enter a title and valid date(s).', 'Calendar');
      return;
    }

    setSaving(true);
    try {
      let notifySummary = null;
      if (dateMode === 'range') {
        await api.post('/calendar/holidays/bulk', {
          title: title.trim(),
          start_date: holidayDate,
          end_date: endDate,
          category,
          description: description.trim()
        });
        notifySummary = {
          summaryTitle: title.trim(),
          summaryBody: `${holidayDate} to ${endDate}${description.trim() ? ` — ${description.trim()}` : ''}`
        };
      } else if (dateMode === 'separate') {
        await api.post('/calendar/holidays/bulk', {
          items: separateItems.map((it) => ({
            holiday_date: it.holiday_date,
            title: it.title.trim(),
            category: it.category,
            description: it.description.trim()
          }))
        });
        notifySummary = {
          summaryTitle: `${separateItems.length} New Calendar Date(s)`,
          summaryBody: separateItems.map((it) => `${it.holiday_date}: ${it.title.trim()}`).join(' | ')
        };
      } else {
        await api.post('/calendar/holidays', {
          title: title.trim(),
          holiday_date: holidayDate,
          category,
          description: description.trim()
        });
        notifySummary = {
          summaryTitle: title.trim(),
          summaryBody: `${holidayDate}${description.trim() ? ` — ${description.trim()}` : ''}`
        };
      }

      toast.success('Dates saved to calendar. Click Confirm & Notify when ready to send alerts.', 'Saved to Calendar');
      setPendingNotify(notifySummary);
      setTitle('');
      setDescription('');
      setSeparateItems([]);
      setShowAddForm(false);
      setSelectedDate(dateMode === 'separate' ? separateItems[0].holiday_date : holidayDate);
      await loadCalendar();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to add calendar entry.', 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmNotify = async () => {
    if (!pendingNotify) return;
    setNotifying(true);
    try {
      await api.post('/calendar/holidays/notify', pendingNotify);
      toast.success('Notifications sent to In-App, Web Push & Telegram!', 'Alerts Sent');
      setPendingNotify(null);
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to send notification.', 'Error');
    } finally {
      setNotifying(false);
    }
  };

  const handleDeleteHoliday = async (id) => {
    try {
      await api.delete(`/calendar/holidays/${id}`);
      toast.info('Calendar entry removed.', 'Deleted');
      await loadCalendar();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Failed to delete entry.', 'Error');
    }
  };

  const eventsRoute =
    user?.role === 'admin'
      ? '/admin/events'
      : user?.role === 'coordinator'
      ? '/coordinator/events'
      : '/volunteer/events';

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative p-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-[#172033] min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition-colors"
        aria-label="Open NSS Events & Holidays Calendar"
        title="NSS Events & Holidays Calendar"
      >
        <Calendar className="w-5 h-5 text-[#172033]" strokeWidth={1.75} />
      </button>

      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        size="xl"
        title="NSS Events & Holidays Calendar"
        subtitle="Solid green dates mark NSS events · Solid orange dates mark holidays & observances"
        headerBadge={
          <div className="w-10 h-10 rounded-xl bg-[#991B1B] text-white flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
        }
      >
        <div className="space-y-4">
          {/* Month Navigation & Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4 text-[#172033]" />
              </button>
              <div className="px-3 text-sm font-bold text-[#172033] min-w-[140px] text-center">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </div>
              <button
                type="button"
                onClick={nextMonth}
                className="p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4 text-[#172033]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewYear(now.getFullYear());
                  setViewMonth(now.getMonth());
                  setSelectedDate(todayYMD);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-medium text-[#475569]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" /> Event
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Holiday
              </span>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setHolidayDate(selectedDate);
                    setEndDate(selectedDate);
                    setShowAddForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add / Bulk Dates
                </button>
              )}
            </div>
          </div>

          {/* Pending Notification Confirmation Banner */}
          {user?.role === 'admin' && pendingNotify && (
            <div className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-950">
                  Saved! Ready to notify volunteers &amp; leaders?
                </div>
                <div className="text-[11px] text-amber-800 truncate">
                  {pendingNotify.summaryTitle} · {pendingNotify.summaryBody}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingNotify(null)}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-amber-900 cursor-pointer"
                >
                  Skip
                </button>
                <button
                  type="button"
                  disabled={notifying}
                  onClick={handleConfirmNotify}
                  className="px-3.5 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {notifying ? 'Sending...' : 'Confirm & Notify'}
                </button>
              </div>
            </div>
          )}

          {/* Admin Add Holiday / Bulk Dates Form */}
          {user?.role === 'admin' && showAddForm && (
            <form
              onSubmit={handleAddHoliday}
              className="p-4 sm:p-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <div className="text-sm font-bold text-[#172033]">
                    Add Calendar Date(s)
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Saves to calendar first — Telegram/Push alerts send only when you confirm
                  </div>
                </div>
                <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 text-xs font-semibold shadow-xs">
                  {[
                    { id: 'single', label: 'Single Date' },
                    { id: 'range', label: 'Bulk Range' },
                    { id: 'separate', label: 'Separate Dates' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDateMode(tab.id)}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                        dateMode === tab.id
                          ? 'bg-[#991B1B] text-white shadow-xs'
                          : 'text-[#64748B] hover:text-[#172033]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {dateMode !== 'separate' && (
                  <>
                    <FloatingInput
                      id="calendar_title"
                      name="title"
                      label="Holiday / Observance Title"
                      placeholder="e.g. Republic Day, NSS Special Camp"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      icon={Tag}
                      required
                    />
                    <ModernSelect
                      id="calendar_category"
                      name="category"
                      label="Category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      options={CATEGORY_OPTIONS}
                      required
                    />
                  </>
                )}
                {dateMode === 'separate' ? (
                  <div className="sm:col-span-2 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                      <div className="flex-1 min-w-0">
                        <ModernDatePicker
                          id="calendar_pick_date"
                          name="holiday_date"
                          label="Pick Date to Add"
                          value={holidayDate}
                          onChange={(e) => setHolidayDate(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={addSeparateDate}
                        className="h-[50px] px-4 rounded-xl bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
                      >
                        <Plus className="w-4 h-4" /> Add Date
                      </button>
                    </div>
                    {separateItems.length > 0 && (
                      <div className="space-y-2.5">
                        {separateItems.map((item) => (
                          <div
                            key={item.holiday_date}
                            className="p-3 rounded-xl border border-[#CBD5E1] bg-white space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#D97706] text-white text-[11px] font-bold">
                                {item.holiday_date}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeSeparateDate(item.holiday_date)}
                                className="text-red-600 hover:bg-red-50 rounded-lg p-1 cursor-pointer"
                                aria-label={`Remove ${item.holiday_date}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <FloatingInput
                                id={`sep_title_${item.holiday_date}`}
                                name="title"
                                label="Title for this date"
                                placeholder="e.g. NSS Special Camp"
                                value={item.title}
                                onChange={(e) => updateSeparateItem(item.holiday_date, 'title', e.target.value)}
                                icon={Tag}
                                required
                              />
                              <ModernSelect
                                id={`sep_cat_${item.holiday_date}`}
                                name="category"
                                label="Category"
                                value={item.category}
                                onChange={(e) => updateSeparateItem(item.holiday_date, 'category', e.target.value)}
                                options={CATEGORY_OPTIONS}
                              />
                            </div>
                            <FloatingInput
                              id={`sep_desc_${item.holiday_date}`}
                              name="description"
                              label="Optional Note"
                              placeholder="Optional note for this date"
                              value={item.description}
                              onChange={(e) => updateSeparateItem(item.holiday_date, 'description', e.target.value)}
                              icon={FileText}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <ModernDatePicker
                      id="calendar_start_date"
                      name="holiday_date"
                      label={dateMode === 'range' ? 'Start Date' : 'Date'}
                      value={holidayDate}
                      onChange={(e) => setHolidayDate(e.target.value)}
                      required
                    />
                    {dateMode === 'range' && (
                      <ModernDatePicker
                        id="calendar_end_date"
                        name="end_date"
                        label="End Date"
                        value={endDate}
                        minDate={holidayDate || '1950-01-01'}
                        onChange={(e) => setEndDate(e.target.value)}
                        required
                      />
                    )}
                    <div className="sm:col-span-2">
                      <FloatingInput
                        id="calendar_description"
                        name="description"
                        label="Short Note (Optional)"
                        placeholder="Optional note shown with the notification"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        icon={FileText}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#475569] cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
                >
                  {saving ? 'Saving...' : 'Save to Calendar'}
                </button>
              </div>
            </form>
          )}

          {/* Month Grid */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-2 sm:p-3">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#64748B] pb-1.5">
              {DAY_HEADERS.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} className="h-11 sm:h-12" />;
                const ymd = toYMD(viewYear, viewMonth, day);
                const hasEvent = Boolean(eventsByDate[ymd]?.length);
                const hasHoliday = Boolean(holidaysByDate[ymd]?.length);
                const isSelected = selectedDate === ymd;
                const isToday = todayYMD === ymd;

                let cellStyle = 'bg-white border-[#E2E8F0] text-[#172033] hover:bg-[#F8FAFC]';
                if (hasEvent) {
                  cellStyle =
                    'bg-[#15803D] border-[#15803D] text-white font-bold hover:bg-[#166534]';
                } else if (hasHoliday) {
                  cellStyle =
                    'bg-[#D97706] border-[#D97706] text-white font-bold hover:bg-[#B45309]';
                }

                return (
                  <button
                    key={ymd}
                    type="button"
                    onClick={() => setSelectedDate(ymd)}
                    className={`h-11 sm:h-12 rounded-xl border text-xs flex items-center justify-center cursor-pointer transition-all ${cellStyle} ${
                      isSelected ? 'ring-2 ring-[#991B1B] ring-offset-1' : ''
                    } ${isToday && !isSelected ? 'underline decoration-2' : ''}`}
                  >
                    <span>{day}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Date Details */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#172033]">
                Schedule for {selectedDate}
              </div>
              {loading && <span className="text-[11px] text-[#64748B]">Loading...</span>}
            </div>

            {selectedEvents.length === 0 && selectedHolidays.length === 0 ? (
              <div className="text-xs text-[#64748B] py-2">
                No NSS events or holidays marked on this date.
              </div>
            ) : (
              <div className="space-y-2">
                {selectedHolidays.map((h) => (
                  <div
                    key={`h-${h.id}`}
                    className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-900">
                        {h.title}{' '}
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-200/70 text-[10px] uppercase">
                          {h.category}
                        </span>
                      </div>
                      {h.description && (
                        <div className="text-[11px] text-amber-800 mt-0.5">{h.description}</div>
                      )}
                    </div>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteHoliday(h.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                        aria-label="Delete holiday"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {selectedEvents.map((ev) => (
                  <div
                    key={`e-${ev.id}`}
                    className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-emerald-950">
                        {ev.title}{' '}
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-200/70 text-emerald-900 text-[10px] uppercase">
                          {ev.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-emerald-800">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {ev.start_time} - {ev.end_time}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {ev.venue}
                        </span>
                        {ev.unit_number && <span>{ev.unit_number}</span>}
                      </div>
                      {ev.description && (
                        <div className="text-[11px] text-emerald-900/80">{ev.description}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        navigate(eventsRoute);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Open <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </GlassModal>
    </>
  );
}
