import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Play,
  QrCode,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={`${rolePrefix}/events`}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0F1F5C] hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Events
          </Link>
          <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
            <QrCode className="w-6 h-6" /> Live Attendance — {event?.title || `Event #${id}`}
          </h1>
          {event && (
            <p className="text-xs sm:text-sm text-slate-600">
              {event.event_date} &bull; {event.start_time}-{event.end_time} &bull; {event.venue}{' '}
              &bull; <strong>{event.hours_credit} hrs credit</strong>
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {event?.status !== 'live' ? (
            <button
              type="button"
              onClick={() => toggleLiveStatus('live')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Play className="w-4 h-4" /> Go Live for Check-in
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggleLiveStatus('closed')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
            >
              <Square className="w-4 h-4" /> Close Event
            </button>
          )}
          <a
            href={`/api/events/${id}/attendance/export`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Attendance Excel
          </a>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live QR & 6-Digit Code Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row items-center gap-6">
        <div className="shrink-0 bg-slate-50 border border-slate-200 rounded-2xl p-3">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Live Check-in QR Code" className="w-52 h-52 object-contain" />
          ) : (
            <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-400">
              Loading QR...
            </div>
          )}
        </div>

        <div className="flex-1 text-center md:text-left space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-blue-50 text-[#0F1F5C]">
            Event Status: {event?.status || '...'}
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            Rotating Attendance Code (Refreshes every 60s)
          </h2>
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
            <div className="px-6 py-3 rounded-xl bg-[#0F1F5C] text-white text-3xl font-black tracking-[0.35em]">
              {code || '------'}
            </div>
            <div className="text-sm text-slate-600">
              Rotates in <strong className="text-red-700">{secondsLeft}s</strong>
            </div>
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                loadToken();
                loadAttendance();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh Code &amp; List
            </button>
          </div>
        </div>
      </div>

      {/* Approved Signups & Attendance Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-extrabold text-[#0F1F5C] flex items-center gap-2">
            <UserCheck className="w-4 h-4" /> Approved Volunteers ({rows.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <th className="py-3 px-4">Volunteer</th>
                <th className="py-3 px-4">Unit / Dept</th>
                <th className="py-3 px-4">Check-in</th>
                <th className="py-3 px-4">Verification</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading attendance...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No approved volunteer sign-ups for this event yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.volunteer_id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{r.volunteer_name}</div>
                      <div className="text-xs text-slate-500">
                        {r.reg_code} &bull; Total Hours: <strong>{r.total_hours}</strong>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-bold text-[#0F1F5C]">{r.unit_number}</span> &bull;{' '}
                      {r.department}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {r.checkin_time ? (
                        <div>
                          <span className="font-semibold text-emerald-700 uppercase">{r.method}</span>{' '}
                          <div className="text-slate-500">
                            {new Date(r.checkin_time).toLocaleString('en-IN')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Not checked in</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {r.verified ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                          Verified (+{event?.hours_credit}h)
                        </span>
                      ) : r.attendance_id ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                          Unverified
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold">
                          Absent
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!r.attendance_id ? (
                        <button
                          type="button"
                          onClick={() => handleManualMark(r.volunteer_id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-bold cursor-pointer"
                        >
                          Mark &amp; Verify
                        </button>
                      ) : r.verified ? (
                        <button
                          type="button"
                          onClick={() => handleVerifyToggle(r.attendance_id, false)}
                          className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold cursor-pointer"
                        >
                          Unverify
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleVerifyToggle(r.attendance_id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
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
