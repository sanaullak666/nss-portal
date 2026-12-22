import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FileSpreadsheet,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  UserCheck
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';
import LoadingIndicator from '../../components/ui/LoadingIndicator';
import TableSkeleton from '../../components/ui/TableSkeleton';
import ScrambleText from '@/components/ui/scramble-text';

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
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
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

    const handleRefreshCodeAndList = async () => {
    setError('');
    setNotice('');
    setRegenerating(true);
    try {
      const [regenRes] = await Promise.all([
        api.post(`/events/${id}/live-token/regenerate`),
        loadAttendance({ silent: true })
      ]);
      setEvent(regenRes.data?.event || event);
      setQrDataUrl(regenRes.data?.qrDataUrl || '');
      setCode(regenRes.data?.code || '');
      notify.success('New attendance code generated');
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate new attendance code.';
      setError(msg);
      notify.error(msg);
    } finally {
      setRegenerating(false);
    }
  };

  return () => {
      clearInterval(timer);
    };
  }, [isLive, loadToken, loadAttendance]);

  const toggleLiveStatus = async (nextStatus) => {
    if (nextStatus === 'closed' && !confirmEndOpen) {
      setConfirmEndOpen(true);
      return;
    }
    setError('');
    setNotice('');
    setStatusBusy(true);
    try {
      await api.patch(`/events/${id}/status`, { status: nextStatus });
      const msg = `Event status changed to ${nextStatus.toUpperCase()}.`;
      setNotice(msg);
      notify.success(msg);
      setConfirmEndOpen(false);
      await loadToken();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update event status.';
      setError(msg);
      notify.error(msg);
    } finally {
      setStatusBusy(false);
    }
  };

  const handleManualMark = async (volunteerId) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/events/${id}/attendance/manual`, { volunteerId, verifyNow: true });
      const msg = 'Attendance marked and verified.';
      setNotice(msg);
      notify.success(msg);
      await loadAttendance();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to mark attendance.';
      setError(msg);
      notify.error(msg);
    }
  };

  const handleVerifyToggle = async (attendanceId, verified) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${id}/attendance/${attendanceId}/verify`, { verified });
      const msg = verified ? 'Attendance verified.' : 'Attendance verification removed.';
      setNotice(msg);
      notify.info(msg);
      await loadAttendance();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update verification.';
      setError(msg);
      notify.error(msg);
    }
  };

  const handleRefreshCodeAndList = async () => {
    setError('');
    setNotice('');
    setRegenerating(true);
    try {
      const [regenRes] = await Promise.all([
        api.post(`/events/${id}/live-token/regenerate`),
        loadAttendance({ silent: true })
      ]);
      setEvent(regenRes.data?.event || event);
      setQrDataUrl(regenRes.data?.qrDataUrl || '');
      setCode(regenRes.data?.code || '');
      notify.success('New attendance code generated');
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate new attendance code.';
      setError(msg);
      notify.error(msg);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        backLink={{ to: `${rolePrefix}/events`, label: 'Back to Events' }}
        badges={[
          {
            label: `Status: ${event?.status || 'loading'}`,
            tone: isLive ? 'success' : 'neutral',
            dot: isLive
          },
          ...(event?.geofence_enabled
            ? [{ label: `Geo-Fence: ${event.geofence_radius_m || 150}m`, tone: 'success' }]
            : [])
        ]}
        title={`Live Attendance — ${event?.title || `Event #${id}`}`}
        subtitle={
          event
            ? `${event.event_date} · ${event.start_time}–${event.end_time} · ${event.venue}`
            : 'Real-time QR code rotation and approved volunteer attendance verification.'
        }
        actions={
          <>
            {event?.status !== 'live' ? (
              <button
                type="button"
                onClick={() => toggleLiveStatus('live')}
                className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] lg:min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                <Play className="w-4 h-4" strokeWidth={1.5} /> Go Live for Check-in
              </button>
            ) : (
              <button
                type="button"
                onClick={() => toggleLiveStatus('closed')}
                className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] lg:min-h-[40px] rounded-full bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                <Square className="w-4 h-4" strokeWidth={1.5} /> Close Event
              </button>
            )}
            <a
              href={`/api/events/${id}/attendance/export`}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] lg:min-h-[40px] rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] text-xs sm:text-sm font-semibold transition-colors duration-150 shadow-xs"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" strokeWidth={1.5} /> Export Attendance Excel
            </a>
          </>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Live QR & 6-Digit Code Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 flex flex-col md:flex-row items-center gap-6">
        <div className="shrink-0 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Live Check-in QR Code" className="w-48 h-48 object-contain" />
          ) : (
            <div className="w-48 h-48 flex items-center justify-center">
              <LoadingIndicator label="Generating QR..." size="sm" />
            </div>
          )}
        </div>

        <div className="flex-1 text-center md:text-left space-y-3">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium capitalize bg-[#EEF2FF] text-[#0F1F5C]">
              {isLive && <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />}
              Status: {event?.status || '...'}
            </div>
            {event?.geofence_enabled && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                Geo-Fenced &middot; {event.geofence_radius_m || 150}m radius
              </div>
            )}
          </div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Event Attendance Code
          </h2>
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
            <div className="px-6 py-3.5 rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white text-3xl font-mono tabular-nums font-bold tracking-[0.25em] shadow-[0_10px_24px_-6px_rgba(153,27,27,0.4)]">
              {code ? <ScrambleText key={code} text={code} speed={28} scrambleOnHover={false} /> : '------'}
            </div>
            <div className="text-xs sm:text-sm text-[#475569]">
              Fixed code for this event&apos;s live check-in
            </div>
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
            <button
              type="button"
              onClick={handleRefreshCodeAndList}
              disabled={regenerating}
              className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] lg:min-h-[36px] rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#172033] hover:bg-white disabled:opacity-60 cursor-pointer transition-colors duration-150"
            >
              <RefreshCw className={`w-4 h-4 ${regenerating ? 'animate-spin' : ''}`} strokeWidth={1.5} />
              {regenerating ? 'Generating...' : 'Refresh Code & List'}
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
            <TableSkeleton rows={4} mobileOnly />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No Approved Volunteers Yet"
              description="Volunteers must sign up and be approved for this event before checking in."
            />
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
                      Verified (Present)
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
                  <div className="text-[#64748B] tabular-nums space-y-0.5">
                    <div>
                      {r.checkin_time
                        ? `${r.method?.toUpperCase()} · ${new Date(r.checkin_time).toLocaleString('en-IN')}`
                        : 'Not checked in'}
                    </div>
                    {r.geofence_verified && r.checkin_distance_m !== null && r.checkin_distance_m !== undefined && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                        GPS Verified ({r.checkin_distance_m}m)
                      </div>
                    )}
                  </div>
                  {!r.attendance_id ? (
                    <button
                      type="button"
                      onClick={() => handleManualMark(r.volunteer_id)}
                      className="px-3.5 min-h-[44px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark &amp; Verify
                    </button>
                  ) : r.verified ? (
                    <button
                      type="button"
                      onClick={() => handleVerifyToggle(r.attendance_id, false)}
                      className="px-3.5 min-h-[44px] rounded-xl bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold cursor-pointer"
                    >
                      Unverify
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleVerifyToggle(r.attendance_id, true)}
                      className="px-3.5 min-h-[44px] rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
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
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <TableSkeleton rows={5} columns={5} desktopOnly />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState
                      icon={UserCheck}
                      title="No Approved Volunteers Yet"
                      description="Volunteers must sign up and be approved for this event before checking in."
                    />
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.volunteer_id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{r.volunteer_name}</div>
                      <div className="text-xs text-[#64748B] tabular-nums">
                        <span className="font-mono">{r.reg_code}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569]">
                      <span className="font-mono font-semibold text-[#0F1F5C]">{r.unit_number}</span>{' '}
                      &middot; {r.department}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      {r.checkin_time ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-emerald-700 uppercase">{r.method}</span>
                            {r.geofence_verified &&
                              r.checkin_distance_m !== null &&
                              r.checkin_distance_m !== undefined && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                                  GPS {r.checkin_distance_m}m
                                </span>
                              )}
                          </div>
                          <div className="text-[#64748B]">
                            {new Date(r.checkin_time).toLocaleString('en-IN')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#64748B]">Not checked in</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {r.verified ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold tabular-nums">
                          Verified (Present)
                        </span>
                      ) : r.attendance_id ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                          Unverified
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] text-xs font-semibold">
                          Absent
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!r.attendance_id ? (
                        <button
                          type="button"
                          onClick={() => handleManualMark(r.volunteer_id)}
                          className="px-3.5 py-1.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-medium cursor-pointer transition-colors duration-150"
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

      <ConfirmationModal
        open={confirmEndOpen}
        onClose={() => !statusBusy && setConfirmEndOpen(false)}
        onConfirm={() => toggleLiveStatus('closed')}
        loading={statusBusy}
        variant="warning"
        title="Close Live Attendance Session?"
        description="Volunteers will no longer be able to scan the QR code or enter the rotating 6-digit check-in code."
        confirmLabel="Close Session"
      />
    </div>
  );
}
