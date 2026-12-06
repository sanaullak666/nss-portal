import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  KeyRound,
  QrCode,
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
            <QrCode className="w-6 h-6" /> QR Attendance Check-in
          </h1>
          <p className="text-sm text-slate-600">
            Scan your coordinator&apos;s live QR code or type the 6-digit rotating code.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Live Events
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Camera Scanner */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F1F5C]">Scan Live Event QR</h2>
          <div className="relative w-full min-h-[240px] rounded-xl bg-slate-100 border border-slate-200 overflow-hidden">
            <div id="qr-reader-region" className="w-full" />
            {!scanning && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-slate-500">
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
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
              >
                <Camera className="w-4 h-4" /> Start Camera Scanner
              </button>
            ) : (
              <button
                type="button"
                onClick={stopScanner}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
              >
                <CameraOff className="w-4 h-4" /> Stop Scanner
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-bold cursor-pointer"
            >
              <ImageUp className="w-4 h-4" /> Upload QR Image
            </button>
          </div>
        </div>

        {/* 6-Digit Manual Code */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F1F5C]">Or Enter 6-Digit Code</h2>
          <form onSubmit={handleManualCodeSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Live Approved Event
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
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
                <p className="mt-1.5 text-xs text-amber-700">
                  To check in, your sign-up for the event must be <strong>Approved</strong> and the
                  coordinator must set the event status to <strong>LIVE</strong>.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                6-Digit Event Code
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit code"
                  required
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm tracking-widest font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || liveEvents.length === 0}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
            >
              {loading ? 'Checking in...' : 'Submit Check-in'}
            </button>
          </form>
        </div>
      </div>

      {/* Attendance History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C]">
          My Attendance History
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Date &amp; Venue</th>
                <th className="py-3 px-4">Hours</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendanceHistory.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    No attendance records yet.
                  </td>
                </tr>
              ) : (
                attendanceHistory.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4 font-bold text-slate-900">{a.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {String(a.event_date).slice(0, 10)} &bull; {a.venue}
                    </td>
                    <td className="py-3 px-4 font-semibold">{a.hours_credit} hrs</td>
                    <td className="py-3 px-4">
                      {a.verified ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                          Verified
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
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
