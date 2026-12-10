import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Play,
  RefreshCw,
  Square,
  UserCheck
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';

export default function LiveEventAttendancePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const rolePrefix = user?.role === 'admin' ? '/admin' : '/coordinator';

  const [event, setEvent] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lastWindowRef = useRef(Math.floor(Date.now() / 60000));

  const loadToken = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const res = await api.get(`/events/${id}/live-token`, { background: silent });
        setEvent(res.data?.event || null);
        setQrDataUrl(res.data?.qrDataUrl || '');
        setCode(res.data?.code || '');
        lastWindowRef.current = Math.floor(Date.now() / 60000);
        setSecondsLeft(res.data?.expiresInSeconds || 60 - (Math.floor(Date.now() / 1000) % 60));
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load live QR token.');
        }
      }
    },
    [id]
  );

  const loadAttendance = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const res = await api.get(`/events/${id}/attendance`, { background: silent });
        setRows(res.data?.rows || []);
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load attendance.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    loadToken();
    loadAttendance();
  }, [loadToken, loadAttendance]);

  const isLive = event?.status === 'live';

  useAutoRefresh(
    () => {
      loadToken({ silent: true });
      return loadAttendance({ silent: true });
    },
    { enabled: true, minIntervalMs: 3000, pollIntervalMs: isLive ? 5000 : 15000 }
  );

  // Sync countdown to 60s window boundaries & refresh immediately when tab regains focus
  useEffect(() => {
    if (!isLive) return;

    const syncClockAndRefresh = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const currentWindow = Math.floor(nowSec / 60);
      setSecondsLeft(60 - (nowSec % 60));

      if (currentWindow !== lastWindowRef.current) {
        lastWindowRef.current = currentWindow;
        loadToken({ silent: true });
        loadAttendance({ silent: true });
      }
    };

    const timer = setInterval(syncClockAndRefresh, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [isLive, loadToken, loadAttendance]);

  const toggleLiveStatus = async (nextStatus) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${id}/status`, { status: nextStatus });
      setNotice(`Event status changed to ${nextStatus.toUpperCase()}.`);
      await loadToken();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update event status.');
    }
  };

  const handleManualMark = async (volunteerId) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/events/${id}/attendance/manual`, { volunteerId, verifyNow: true });
      setNotice('Attendance marked and verified (+hours credited).');
      await loadAttendance();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to mark attendance.');
    }
  };

  const handleVerifyToggle = async (attendanceId, verified) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${id}/attendance/${attendanceId}/verify`, { verified });
      setNotice(verified ? 'Attendance verified & hours credited.' : 'Attendance unverified & hours deducted.');
      await loadAttendance();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update verification.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-5">
        <div>
          <Link
            to={`${rolePrefix}/events`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F1F5C] hover:underline mb-1.5"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Back to Events
          </Link>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Live Attendance &mdash; {event?.title || `Event #${id}`}
          </h1>
          {event && (
            <p className="text-xs sm:text-sm text-[#475569] tabular-nums mt-1">
              {event.event_date} &middot; {event.start_time}-{event.end_time} &middot; {event.venue}{' '}
              &middot; <strong className="font-semibold text-[#0F172A]">{event.hours_credit} hrs credit</strong>
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {event?.status !== 'live' ? (
            <button
              type="button"
              onClick={() => toggleLiveStatus('live')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer transition-colors duration-150"
            >
              <Play className="w-4 h-4" strokeWidth={1.5} /> Go Live for Check-in
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggleLiveStatus('closed')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-medium cursor-pointer transition-colors duration-150"
            >
              <Square className="w-4 h-4" strokeWidth={1.5} /> Close Event
            </button>
          )}
          <a
            href={`/api/events/${id}/attendance/export`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#111827]/15 bg-white text-[#111827] text-xs font-medium hover:bg-[#ECEFF4] transition-colors duration-150"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} /> Export Attendance Excel
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.5} />
          <span>{notice}</span>
        </div>
      )}

      {/* Live QR & 6-Digit Code Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 flex flex-col md:flex-row items-center gap-6">
        <div className="shrink-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Live Check-in QR Code" className="w-48 h-48 object-contain" />
          ) : (
            <div className="w-48 h-48 flex items-center justify-center text-xs text-[#64748B]">
              Loading QR
            </div>
          )}
        </div>

        <div className="flex-1 text-center md:text-left space-y-3">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium capitalize bg-[#EEF2FF] text-[#0F1F5C]">
            {isLive && <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />}
            Status: {event?.status || '...'}
          </div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Rotating Attendance Code (60s window)
          </h2>
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
            <div className="px-5 py-3 rounded-xl bg-[#091442] text-white text-3xl font-mono tabular-nums font-semibold tracking-[0.25em]">
              {code || '------'}
            </div>
            <div className="text-sm text-[#475569] tabular-nums">
              Rotates in <strong className="font-semibold text-[#C81E2B]">{secondsLeft}s</strong>
            </div>
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                loadToken();
                loadAttendance();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#111827]/15 text-xs font-medium text-[#4B5565] hover:bg-[#ECEFF4] cursor-pointer transition-colors duration-150"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.5} /> Refresh Code &amp; List
            </button>
          </div>
        </div>
      </div>

      {/* Approved Signups & Attendance Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h3 className="font-semibold text-[#0F172A] text-sm flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#64748B]" strokeWidth={1.5} /> Approved Volunteers (
            <span className="tabular-nums">{rows.length}</span>)
          </h3>
        </div>
        {/* Mobile Attendance Cards */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {loading ? (
            <div className="py-8 text-center text-sm text-[#64748B]">Loading attendance</div>
          ) : rows.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#64748B]">
              No approved volunteer sign-ups for this event yet
            </div>
          ) : (
            rows.map((r) => (
              <div key={r.volunteer_id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] text-sm">{r.volunteer_name}</div>
                    <div className="text-xs text-[#64748B] font-mono">
                      {r.reg_code} &middot; {r.unit_number}
                    </div>
                    <div className="text-xs text-[#475569]">{r.department}</div>
                  </div>
                  {r.verified ? (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold tabular-nums">
                      Verified (+{event?.hours_credit}h)
                    </span>
                  ) : r.attendance_id ? (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                      Unverified
                    </span>
                  ) : (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] text-xs font-semibold">
                      Absent
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#64748B] tabular-nums">
                    {r.checkin_time
                      ? `${r.method?.toUpperCase()} · ${new Date(r.checkin_time).toLocaleString('en-IN')}`
                      : 'Not checked in'}
                  </span>
                  {!r.attendance_id ? (
                    <button
                      type="button"
                      onClick={() => handleManualMark(r.volunteer_id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark &amp; Verify
                    </button>
                  ) : r.verified ? (
                    <button
                      type="button"
                      onClick={() => handleVerifyToggle(r.attendance_id, false)}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                    >
                      Unverify
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleVerifyToggle(r.attendance_id, true)}
                      className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Verify Hours
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-4">Volunteer</th>
                <th className="py-3 px-4">Unit / Department</th>
                <th className="py-3 px-4">Check-in</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/8">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#6B7487]">
                    Loading attendance
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#6B7487]">
                    No approved volunteer sign-ups for this event yet
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.volunteer_id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#111827]">{r.volunteer_name}</div>
                      <div className="text-xs text-[#6B7487] tabular-nums">
                        <span className="font-mono">{r.reg_code}</span> &middot; Total Hours:{' '}
                        <strong className="font-medium text-[#111827]">{r.total_hours}</strong>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4B5565]">
                      <span className="font-mono font-medium text-[#0F1F5C]">{r.unit_number}</span>{' '}
                      &middot; {r.department}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {r.checkin_time ? (
                        <div>
                          <span className="font-medium text-emerald-700 uppercase">{r.method}</span>
                          <div className="text-[#6B7487]">
                            {new Date(r.checkin_time).toLocaleString('en-IN')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#6B7487]">Not checked in</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {r.verified ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium tabular-nums">
                          Verified (+{event?.hours_credit}h)
                        </span>
                      ) : r.attendance_id ? (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                          Unverified
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-[#F5F7FA] border border-[#111827]/10 text-[#6B7487] text-xs font-medium">
                          Absent
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!r.attendance_id ? (
                        <button
                          type="button"
                          onClick={() => handleManualMark(r.volunteer_id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium cursor-pointer transition-colors duration-150"
                        >
                          Mark &amp; Verify
                        </button>
                      ) : r.verified ? (
                        <button
                          type="button"
                          onClick={() => handleVerifyToggle(r.attendance_id, false)}
                          className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium cursor-pointer transition-colors duration-150"
                        >
                          Unverify
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleVerifyToggle(r.attendance_id, true)}
                          className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer transition-colors duration-150"
                        >
                          Verify Hours
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
