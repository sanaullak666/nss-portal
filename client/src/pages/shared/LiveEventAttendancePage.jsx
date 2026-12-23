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
import SlidingTabTable from '@/components/ui/sliding-tab-table';
import { Button } from '@/components/ui/button';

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
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => toggleLiveStatus('live')}
                className="gap-1.5"
              >
                <Play className="w-4 h-4" strokeWidth={1.5} /> Go Live for Check-in
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => toggleLiveStatus('closed')}
                className="gap-1.5"
              >
                <Square className="w-4 h-4" strokeWidth={1.5} /> Close Event
              </Button>
            )}
            <Button asChild variant="secondary" size="md" className="gap-1.5">
              <a href={`/api/events/${id}/attendance/export`}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" strokeWidth={1.5} /> Export Attendance Excel
              </a>
            </Button>
          </>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Live QR & 6-Digit Code Card */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 flex flex-col md:flex-row items-center gap-6">
        <div className="shrink-0 bg-[#F5F6F5] border border-[#E3E7E4] rounded-2xl p-3">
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
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-[13px] font-medium capitalize bg-[#EEF2FF] text-[#0F1F5C]">
              {isLive && <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />}
              Status: {event?.status || '...'}
            </div>
            {event?.geofence_enabled && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[13px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                Geo-Fenced &middot; {event.geofence_radius_m || 150}m radius
              </div>
            )}
          </div>
          <h2 className="text-[20px] font-semibold text-[#0F172A]">
            Event Attendance Code
          </h2>
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
            <div className="px-6 py-3.5 rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white text-3xl font-mono tabular-nums font-bold tracking-[0.25em] shadow-[0_10px_24px_-6px_rgba(153,27,27,0.4)]">
              {code ? <ScrambleText key={code} text={code} speed={28} scrambleOnHover={false} /> : '------'}
            </div>
            <div className="text-[15px] text-[#475569]">
              Fixed code for this event&apos;s live check-in
            </div>
          </div>
          <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleRefreshCodeAndList}
              loading={regenerating}
              className="gap-1.5"
            >
              {!regenerating && <RefreshCw className="w-4 h-4" strokeWidth={1.5} />}
              {regenerating ? 'Generating...' : 'Refresh Code & List'}
            </Button>
          </div>
        </div>
      </div>

      {/* Approved Signups & Attendance Sliding Tab Table */}
      {loading ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] flex items-center justify-between">
            <h3 className="font-semibold tracking-[-0.02em] text-[#0F172A] text-[17px] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#646D67]" strokeWidth={1.5} /> Approved Volunteers
            </h3>
          </div>
          <TableSkeleton rows={5} columns={5} />
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <EmptyState
            icon={UserCheck}
            title="No Approved Volunteers Yet"
            description="Volunteers must sign up and be approved for this event before checking in."
          />
        </div>
      ) : (
        <SlidingTabTable
          title={`Approved Volunteers (${rows.length})`}
          description="Filter check-in status live and manually verify or update attendance."
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'verified', label: 'Verified' },
            { value: 'unverified', label: 'Unverified' },
            { value: 'absent', label: 'Absent' }
          ]}
          rows={rows.map((r) => ({
            ...r,
            id: r.volunteer_id,
            status: r.verified ? 'verified' : r.attendance_id ? 'unverified' : 'absent'
          }))}
          emptyMessage="No volunteers in this status."
          renderMobileCard={(r) => (
            <div className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-[#0F172A] text-[15px]">{r.volunteer_name}</div>
                  <div className="text-[13px] font-medium text-[#64748B]">
                    <span className="font-mono">{r.reg_code}</span> &middot; {r.unit_number}
                  </div>
                  <div className="text-[13px] font-medium text-[#475569]">{r.department}</div>
                </div>
                {r.verified ? (
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium tabular-nums whitespace-nowrap">
                    Verified (Present)
                  </span>
                ) : r.attendance_id ? (
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[13px] font-medium whitespace-nowrap">
                    Unverified
                  </span>
                ) : (
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] text-[13px] font-medium whitespace-nowrap">
                    Absent
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[13px] font-medium">
                <div className="text-[#64748B] tabular-nums space-y-0.5">
                  <div>
                    {r.checkin_time
                      ? `${r.method?.toUpperCase()} · ${new Date(r.checkin_time).toLocaleString('en-IN')}`
                      : 'Not checked in'}
                  </div>
                  {r.geofence_verified && r.checkin_distance_m !== null && r.checkin_distance_m !== undefined && (
                    <div className="inline-flex items-center gap-1 text-[13px] font-medium text-emerald-700">
                      <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                      GPS Verified ({r.checkin_distance_m}m)
                    </div>
                  )}
                </div>
                {!r.attendance_id ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => handleManualMark(r.volunteer_id)}
                  >
                    Mark &amp; Verify
                  </Button>
                ) : r.verified ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => handleVerifyToggle(r.attendance_id, false)}
                  >
                    Unverify
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => handleVerifyToggle(r.attendance_id, true)}
                  >
                    Verify Hours
                  </Button>
                )}
              </div>
            </div>
          )}
          columns={[
            {
              key: 'volunteer',
              header: 'Volunteer',
              cell: (r) => (
                <div>
                  <div className="font-medium text-[#0F172A]">{r.volunteer_name}</div>
                  <div className="text-[13px] font-medium text-[#64748B] tabular-nums font-mono">{r.reg_code}</div>
                </div>
              )
            },
            {
              key: 'unit',
              header: 'Unit / Department',
              cell: (r) => (
                <div className="text-[13px] font-medium text-[#475569]">
                  <span className="text-[#0F1F5C]">{r.unit_number}</span>{' '}
                  &middot; {r.department}
                </div>
              )
            },
            {
              key: 'checkin',
              header: 'Check-in',
              cell: (r) =>
                r.checkin_time ? (
                  <div className="text-[13px] font-medium tabular-nums space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-emerald-700 uppercase">{r.method}</span>
                      {r.geofence_verified &&
                        r.checkin_distance_m !== null &&
                        r.checkin_distance_m !== undefined && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium">
                            GPS {r.checkin_distance_m}m
                          </span>
                        )}
                    </div>
                    <div className="text-[#64748B]">
                      {new Date(r.checkin_time).toLocaleString('en-IN')}
                    </div>
                  </div>
                ) : (
                  <span className="text-[13px] font-medium text-[#64748B]">Not checked in</span>
                )
            },
            {
              key: 'verification',
              header: 'Verification',
              cell: (r) =>
                r.verified ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] font-medium tabular-nums whitespace-nowrap">
                    Verified (Present)
                  </span>
                ) : r.attendance_id ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[13px] font-medium whitespace-nowrap">
                    Unverified
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] text-[13px] font-medium whitespace-nowrap">
                    Absent
                  </span>
                )
            },
            {
              key: 'action',
              header: 'Action',
              align: 'right',
              cell: (r) =>
                !r.attendance_id ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => handleManualMark(r.volunteer_id)}
                  >
                    Mark &amp; Verify
                  </Button>
                ) : r.verified ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => handleVerifyToggle(r.attendance_id, false)}
                  >
                    Unverify
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => handleVerifyToggle(r.attendance_id, true)}
                  >
                    Verify Hours
                  </Button>
                )
            }
          ]}
        />
      )}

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
