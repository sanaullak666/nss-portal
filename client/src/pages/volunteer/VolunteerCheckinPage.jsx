import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  KeyRound,
  RefreshCw
} from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">QR Attendance Check-in</h1>
          <p className="text-sm text-[#475569] mt-1">
            Scan your coordinator&apos;s live QR code or type the 6-digit rotating code
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadData()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#111827]/15 bg-white text-xs font-medium text-[#4B5565] hover:bg-[#ECEFF4] cursor-pointer transition-colors duration-150"
        >
          <RefreshCw className="w-4 h-4" strokeWidth={1.5} /> Refresh Live Events
        </button>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.5} />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Camera Scanner */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A]">Scan Live Event QR</h2>
          <div className="relative w-full min-h-[240px] rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden">
            <div id="qr-reader-region" className="w-full" />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-[#6B7487]">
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
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-sm font-medium cursor-pointer transition-colors duration-150"
              >
                <Camera className="w-4 h-4" strokeWidth={1.5} /> Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-sm font-medium cursor-pointer transition-colors duration-150"
              >
                <CameraOff className="w-4 h-4" strokeWidth={1.5} /> Stop Scanner
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg border border-[#111827]/15 bg-white hover:bg-[#ECEFF4] disabled:opacity-50 text-[#111827] text-sm font-medium cursor-pointer transition-colors duration-150"
            >
              <ImageUp className="w-4 h-4 text-[#4B5565]" strokeWidth={1.5} /> Upload QR Image
            </button>
          </div>
        </div>

        {/* 6-Digit Manual Code */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A]">Or Enter 6-Digit Code</h2>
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
              <label className="block text-xs font-medium text-[#4B5565] mb-1">
                6-Digit Event Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#6B7487] absolute left-3 top-3" strokeWidth={1.5} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  required
                  className="w-full rounded-lg border border-[#111827]/15 pl-9 pr-3.5 py-2.5 text-sm font-mono tabular-nums tracking-[0.2em] font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || liveEvents.length === 0}
              className="w-full py-2.5 px-4 rounded-lg bg-[#16A34A] hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer transition-colors duration-150"
            >
              {loading ? 'Checking in...' : 'Submit Check-in'}
            </button>
          </form>
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#111827]/10 font-semibold text-[#111827] text-sm">
          My Attendance History
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-[#F5F7FA] border-b border-[#111827]/10 text-xs font-medium text-[#6B7487]">
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Date &amp; Venue</th>
                <th className="py-3 px-4">Hours</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/8">
              {attendanceHistory.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#6B7487]">
                    No attendance records yet
                  </td>
                </tr>
              ) : (
                attendanceHistory.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F5F7FA]/60">
                    <td className="py-3 px-4 font-medium text-[#111827]">{a.title}</td>
                    <td className="py-3 px-4 text-xs text-[#4B5565] tabular-nums">
                      {String(a.event_date).slice(0, 10)} &middot; {a.venue}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#111827]">
                      {a.hours_credit} hrs
                    </td>
                    <td className="py-3 px-4">
                      {a.verified ? (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                          Verified
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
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
