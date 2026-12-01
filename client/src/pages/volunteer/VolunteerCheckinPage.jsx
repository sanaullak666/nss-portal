import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, CameraOff, CheckCircle2, KeyRound, QrCode } from 'lucide-react';
import api from '../../api/client';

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

  const loadData = useCallback(async () => {
    try {
      const [evRes, attRes] = await Promise.all([
        api.get('/volunteer/events'),
        api.get('/attendance/my')
      ]);
      const approvedLive = (evRes.data?.events || []).filter(
        (e) => e.status === 'live' && e.signup_status === 'approved'
      );
      setLiveEvents(approvedLive);
      if (approvedLive.length > 0 && !selectedEventId) {
        setSelectedEventId(String(approvedLive[0].id));
      }
      setAttendanceHistory(attRes.data?.records || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load check-in details.');
    }
  }, [selectedEventId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch (e) {}
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const submitQrPayload = async (decodedText) => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await api.post('/attendance/checkin', { qrPayload: decodedText });
      setSuccess(res.data?.message || 'Checked in successfully!');
      await stopScanner();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'QR Check-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const startScanner = async () => {
    setError('');
    setSuccess('');
    try {
      const html5Qr = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5Qr;
      setScanning(true);
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          submitQrPayload(decodedText);
        },
        () => {}
      );
    } catch (err) {
      setScanning(false);
      setError('Camera unavailable or permission denied. You can enter the 6-digit code manually.');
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
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
          <QrCode className="w-6 h-6" /> QR Attendance Check-in
        </h1>
        <p className="text-sm text-slate-600">
          Scan your coordinator&apos;s live QR code or type the 6-digit rotating code.
        </p>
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
          <div
            id="qr-reader-region"
            className="w-full min-h-[240px] rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center text-xs text-slate-500"
          >
            {!scanning && 'Camera preview appears here when scanning'}
          </div>
          <div className="flex gap-3">
            {!scanning ? (
              <button
                type="button"
                onClick={startScanner}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-bold cursor-pointer"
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
                          Pending Verification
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
