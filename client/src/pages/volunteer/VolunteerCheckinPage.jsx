import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Camera,
  CameraOff,
  ImageUp,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import EmptyState from '../../components/ui/EmptyState';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';

export default function VolunteerCheckinPage() {
  const toast = useToast();
  const [liveEvents, setLiveEvents] = useState([]);
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const scannerRef = useRef(null);
  const scanLockRef = useRef(false);
  const fileInputRef = useRef(null);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    try {
      const [evRes, attRes] = await Promise.all([
        api.get('/volunteer/events', { background: silent }),
        api.get('/attendance/my', { background: silent })
      ]);
      const approvedLive = (evRes.data?.events || []).filter(
        (e) => e.status === 'live' && e.signup_status === 'approved'
      );
      setLiveEvents(approvedLive);
      setSelectedEventId((prev) => {
        if (prev && approvedLive.some((e) => String(e.id) === String(prev))) {
          return prev;
        }
        return approvedLive.length > 0 ? String(approvedLive[0].id) : '';
      });
      setAttendanceHistory(attRes.data?.records || []);
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load check-in details.');
      }
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoRefresh(() => loadData({ silent: true }), { enabled: !scanning && !loading });

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      const instance = scannerRef.current;
      scannerRef.current = null;
      try {
        await instance.stop();
      } catch (e) {}
      try {
        instance.clear();
      } catch (e) {}
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const submitQrPayload = useCallback(
    async (decodedText) => {
      if (scanLockRef.current) return;
      scanLockRef.current = true;
      setError('');
      setSuccess('');
      setLoading(true);
      await stopScanner();

      try {
        const res = await api.post('/attendance/checkin', { qrPayload: decodedText });
        const msg = res.data?.message || 'Checked in successfully!';
        setSuccess(msg);
        toast.success(msg, 'Attendance Checked In');
        await loadData();
      } catch (err) {
        const msg = err.response?.data?.error || 'QR Check-in failed.';
        setError(msg);
        toast.error(msg, 'Check-in Failed');
      } finally {
        setLoading(false);
        scanLockRef.current = false;
      }
    },
    [loadData, stopScanner]
  );

  const startScanner = async () => {
    setError('');
    setSuccess('');
    scanLockRef.current = false;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError(
        'Camera access requires HTTPS (or localhost) and camera support. Use "Upload QR Image" or the 6-digit code instead.'
      );
      return;
    }

    await stopScanner();

    try {
      const html5Qr = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5Qr;
      setScanning(true);

      let cameraConfig = { facingMode: 'environment' };
      try {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras && cameras.length > 0) {
          const preferred =
            cameras.find((c) => /back|rear|environment/i.test(c.label || '')) || cameras[0];
          cameraConfig = preferred.id;
        }
      } catch (camListErr) {
        // Fallback to facingMode constraint if getCameras is restricted before permission
      }

      await html5Qr.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          submitQrPayload(decodedText);
        },
        () => {}
      );
    } catch (err) {
      await stopScanner();
      setError(
        'Camera unavailable or permission denied. Try "Upload QR Image" or enter the 6-digit code manually.'
      );
    }
  };

  const handleQrImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setSuccess('');
    await stopScanner();

    const tempScanner = new Html5Qrcode('qr-file-reader-region');
    try {
      const decodedText = await tempScanner.scanFile(file, false);
      await submitQrPayload(decodedText);
    } catch (err) {
      setError('Could not detect a valid event QR code in that image. Try the 6-digit code instead.');
    } finally {
      try {
        tempScanner.clear();
      } catch (clearErr) {}
    }
  };

  const handleManualCodeSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.post('/attendance/checkin', {
        eventId: Number(selectedEventId),
        code: code.trim()
      });
      const msg = res.data?.message || 'Checked in successfully!';
      setSuccess(msg);
      toast.success(msg, 'Attendance Checked In');
      setCode('');
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error || 'Check-in failed.';
      setError(msg);
      toast.error(msg, 'Check-in Failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          {
            label: `${liveEvents.length} Live Approved`,
            tone: liveEvents.length > 0 ? 'success' : 'neutral',
            dot: liveEvents.length > 0
          },
          { label: `${attendanceHistory.length} Recorded Check-ins` }
        ]}
        title="QR Attendance Check-in"
        subtitle="Scan your Unit Leader's rotating live QR code, upload a captured QR photo, or enter the 6-digit event code."
        actions={
          <button
            type="button"
            onClick={() => loadData()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033] text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.5} /> Refresh Live Events
          </button>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{success}</AlertBanner>

      {liveEvents.length === 0 && (
        <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-bold text-[#0F1F5C]">No Live Approved Events Right Now</div>
            <p className="text-xs text-[#475569]">
              To check in, first sign up for an Open event (and wait for Unit Leader approval), then wait until the event is marked Live.
            </p>
          </div>
          <Link
            to="/volunteer/events"
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold shrink-0 transition-colors"
          >
            <CalendarDays className="w-4 h-4" /> Browse Open Events
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Camera Scanner */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} /> Scan Live Event QR
          </h2>
          <div className="relative w-full min-h-[240px] rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden">
            <div id="qr-reader-region" className="w-full" />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[#64748B]">
                Camera preview appears here when scanning
              </div>
            )}
          </div>
          <div id="qr-file-reader-region" className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleQrImageUpload}
            className="hidden"
          />
          <div className="flex flex-wrap gap-3">
            {!scanning ? (
              <button
                type="button"
                onClick={startScanner}
                disabled={loading}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                <Camera className="w-4 h-4" strokeWidth={1.5} /> Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
              >
                <CameraOff className="w-4 h-4" strokeWidth={1.5} /> Stop Scanner
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white disabled:opacity-50 text-[#172033] text-sm font-semibold cursor-pointer transition-colors duration-150"
            >
              <ImageUp className="w-4 h-4 text-[#475569]" strokeWidth={1.5} /> Upload QR Image
            </button>
          </div>
        </div>

        {/* 6-Digit Manual Code */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#172033] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#991B1B]" strokeWidth={1.6} /> Or Enter 6-Digit Code
          </h2>
          <form onSubmit={handleManualCodeSubmit} className="space-y-4">
            <ModernSelect
              id="checkin_event"
              name="selectedEventId"
              label="Live Approved Event"
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              placeholder={liveEvents.length === 0 ? 'No live approved events right now' : 'Select live event'}
              disabled={liveEvents.length === 0}
              required
              helperText={
                liveEvents.length === 0
                  ? 'To check in, your sign-up for the event must be Approved and the coordinator must set the event status to live.'
                  : null
              }
              options={liveEvents.map((ev) => ({
                value: String(ev.id),
                label: `${ev.title} (${ev.event_date})`
              }))}
            />

            <FloatingInput
              id="checkin_code"
              name="code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              label="6-Digit Event Code"
              hint="Rotating code"
              placeholder="Enter 6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              icon={KeyRound}
              inputClassName="font-mono tabular-nums tracking-[0.2em] font-semibold"
              required
            />

            <button
              type="submit"
              disabled={loading || liveEvents.length === 0}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Checking in...' : 'Submit Check-in'}
            </button>
          </form>
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base">
          My Attendance History
        </div>
        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[#E2E8F0]">
          {attendanceHistory.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No Attendance Records Yet"
              description="Scan an event QR code or enter the rotating check-in code above to log hours."
            />
          ) : (
            attendanceHistory.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-[#0F172A] text-sm truncate">{a.title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {String(a.event_date).slice(0, 10)} &middot; {a.venue} &middot; {a.hours_credit} hrs
                  </div>
                </div>
                {a.verified ? (
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    Verified
                  </span>
                ) : (
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                    Unverified
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Date &amp; Venue</th>
                <th className="py-3 px-4">Hours</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {attendanceHistory.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <EmptyState
                      icon={QrCode}
                      title="No Attendance Records Yet"
                      description="Scan an event QR code or enter the rotating check-in code above to log hours."
                    />
                  </td>
                </tr>
              ) : (
                attendanceHistory.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0F172A]">{a.title}</td>
                    <td className="py-3 px-4 text-xs text-[#475569] tabular-nums">
                      {String(a.event_date).slice(0, 10)} &middot; {a.venue}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-[#0F172A]">
                      {a.hours_credit} hrs
                    </td>
                    <td className="py-3 px-4">
                      {a.verified ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                          Verified
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                          Unverified
                        </span>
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
