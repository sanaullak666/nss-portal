import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  ImageUp,
  KeyRound,
  QrCode,
  RefreshCw
} from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';

export default function VolunteerCheckinPage() {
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
        setSuccess(res.data?.message || 'Checked in successfully!');
        await loadData();
      } catch (err) {
        setError(err.response?.data?.error || 'QR Check-in failed.');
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
      setSuccess(res.data?.message || 'Checked in successfully!');
      setCode('');
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Check-in failed.');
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
        subtitle="Scan your Programme Officer's rotating live QR code, upload a captured QR photo, or enter the 6-digit event code."
        actions={
          <button
            type="button"
            onClick={() => loadData()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold cursor-pointer transition-colors duration-150"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.5} /> Refresh Live Events
          </button>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{success}</AlertBanner>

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
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
              >
                <Camera className="w-4 h-4" strokeWidth={1.5} /> Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#C81E2B] hover:bg-[#991B1B] text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
              >
                <CameraOff className="w-4 h-4" strokeWidth={1.5} /> Stop Scanner
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-white disabled:opacity-50 text-[#0F172A] text-sm font-semibold cursor-pointer transition-colors duration-150"
            >
              <ImageUp className="w-4 h-4 text-[#475569]" strokeWidth={1.5} /> Upload QR Image
            </button>
          </div>
        </div>

        {/* 6-Digit Manual Code */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} /> Or Enter 6-Digit Code
          </h2>
          <form onSubmit={handleManualCodeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Live Approved Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
              >
                {liveEvents.length === 0 ? (
                  <option value="">No live approved events right now</option>
                ) : (
                  liveEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({ev.event_date})
                    </option>
                  ))
                )}
              </select>
              {liveEvents.length === 0 && (
                <p className="mt-1.5 text-xs text-amber-800">
                  To check in, your sign-up for the event must be Approved and the coordinator must
                  set the event status to live.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                6-Digit Event Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" strokeWidth={1.5} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] pl-10 pr-3.5 py-2.5 text-sm font-mono tabular-nums tracking-[0.2em] font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || liveEvents.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
            >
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
