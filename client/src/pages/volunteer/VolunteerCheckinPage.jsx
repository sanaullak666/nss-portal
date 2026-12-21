import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Camera,
  CameraOff,
  ImageUp,
  KeyRound,
  Loader2,
  LocateFixed,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import EmptyState from '../../components/ui/EmptyState';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';

function computeDistanceMeters(lat1, lng1, lat2, lng2) {
  const nums = [lat1, lng1, lat2, lng2].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [aLat, aLng, bLat, bLng] = nums;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)));
}

export default function VolunteerCheckinPage() {
  const [liveEvents, setLiveEvents] = useState([]);
  const [attendanceHistory, setAttendanceHistory] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [geoCoords, setGeoCoords] = useState(null);
  const [geoError, setGeoError] = useState('');

  const scannerRef = useRef(null);
  const scanLockRef = useRef(false);
  const fileInputRef = useRef(null);
  const liveEventsRef = useRef([]);
  const geoCoordsRef = useRef(null);

  useEffect(() => {
    liveEventsRef.current = liveEvents;
  }, [liveEvents]);

  const captureVolunteerGps = useCallback(async ({ forceFresh = false } = {}) => {
    const cached = geoCoordsRef.current;
    if (!forceFresh && cached && Date.now() - cached.capturedAt < 45000) {
      return cached;
    }

    if (!navigator.geolocation) {
      const msg = 'GPS location is not supported on this browser/device.';
      setGeoError(msg);
      throw new Error(msg);
    }

    setLocatingGps(true);
    setGeoError('');
    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: forceFresh ? 0 : 45000
        });
      });
      const next = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy || 0),
        capturedAt: Date.now()
      };
      geoCoordsRef.current = next;
      setGeoCoords(next);
      return next;
    } catch (geoErr) {
      let msg = 'Could not read your device location.';
      if (geoErr?.code === 1) {
        msg = 'Location permission denied. Allow GPS/Location access for NSS PU to check in.';
      } else if (geoErr?.code === 3) {
        msg = 'GPS location timed out. Move to an open area or tap Verify My Location.';
      }
      setGeoError(msg);
      throw new Error(msg);
    } finally {
      setLocatingGps(false);
    }
  }, []);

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

  const selectedEvent =
    liveEvents.find((e) => String(e.id) === String(selectedEventId)) || liveEvents[0] || null;
  const activeGeoEvent =
    (selectedEvent?.geofence_enabled ? selectedEvent : null) ||
    liveEvents.find((e) => e.geofence_enabled) ||
    null;

  useEffect(() => {
    if (!activeGeoEvent || geoCoordsRef.current) return;
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (perm.state === 'granted') {
            captureVolunteerGps().catch(() => {});
          }
        })
        .catch(() => {});
    }
  }, [activeGeoEvent, captureVolunteerGps]);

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

      let scannedEvent = null;
      try {
        const parsed = JSON.parse(String(decodedText || '').trim());
        if (parsed?.eventId) {
          scannedEvent = liveEventsRef.current.find(
            (ev) => String(ev.id) === String(parsed.eventId)
          );
        }
      } catch (e) {}

      try {
        let gpsPayload = {};
        if (scannedEvent?.geofence_enabled) {
          const gps = await captureVolunteerGps();
          gpsPayload = { lat: gps.lat, lng: gps.lng };
        } else if (geoCoordsRef.current && Date.now() - geoCoordsRef.current.capturedAt < 25000) {
          gpsPayload = { lat: geoCoordsRef.current.lat, lng: geoCoordsRef.current.lng };
        }

        let res;
        try {
          res = await api.post('/attendance/checkin', {
            qrPayload: decodedText,
            ...gpsPayload
          });
        } catch (firstErr) {
          if (firstErr.response?.data?.code === 'GEOFENCE_LOCATION_REQUIRED') {
            const gps = await captureVolunteerGps({ forceFresh: true });
            res = await api.post('/attendance/checkin', {
              qrPayload: decodedText,
              lat: gps.lat,
              lng: gps.lng
            });
          } else {
            throw firstErr;
          }
        }

        const msg = res.data?.message || 'Checked in successfully!';
        setSuccess(msg);
        notify.success(msg);
        loadData({ silent: true }).catch(() => {});
      } catch (err) {
        const msg = err.response?.data?.error || err.message || 'QR Check-in failed.';
        setError(msg);
        notify.error(msg);
      } finally {
        setLoading(false);
        scanLockRef.current = false;
      }
    },
    [captureVolunteerGps, loadData, stopScanner]
  );

  const startScanner = async () => {
    setError('');
    setSuccess('');
    scanLockRef.current = false;

    if (activeGeoEvent && (!geoCoordsRef.current || Date.now() - geoCoordsRef.current.capturedAt >= 45000)) {
      captureVolunteerGps().catch(() => {});
    }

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
      const targetEv = liveEvents.find((ev) => String(ev.id) === String(selectedEventId));
      let gpsPayload = {};
      if (targetEv?.geofence_enabled) {
        const gps = await captureVolunteerGps();
        gpsPayload = { lat: gps.lat, lng: gps.lng };
      } else if (geoCoordsRef.current && Date.now() - geoCoordsRef.current.capturedAt < 25000) {
        gpsPayload = { lat: geoCoordsRef.current.lat, lng: geoCoordsRef.current.lng };
      }

      let res;
      try {
        res = await api.post('/attendance/checkin', {
          eventId: Number(selectedEventId),
          code: code.trim(),
          ...gpsPayload
        });
      } catch (firstErr) {
        if (firstErr.response?.data?.code === 'GEOFENCE_LOCATION_REQUIRED') {
          const gps = await captureVolunteerGps({ forceFresh: true });
          res = await api.post('/attendance/checkin', {
            eventId: Number(selectedEventId),
            code: code.trim(),
            lat: gps.lat,
            lng: gps.lng
          });
        } else {
          throw firstErr;
        }
      }

      const msg = res.data?.message || 'Checked in successfully!';
      setSuccess(msg);
      notify.success(msg);
      setCode('');
      loadData({ silent: true }).catch(() => {});
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Check-in failed.';
      setError(msg);
      notify.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const liveDistanceMeters =
    activeGeoEvent && geoCoords
      ? computeDistanceMeters(
          activeGeoEvent.venue_lat,
          activeGeoEvent.venue_lng,
          geoCoords.lat,
          geoCoords.lng
        )
      : null;
  const isInsideGeofence =
    liveDistanceMeters !== null &&
    activeGeoEvent &&
    liveDistanceMeters <= Number(activeGeoEvent.geofence_radius_m || 150);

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

      {activeGeoEvent && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            liveDistanceMeters !== null && isInsideGeofence
              ? 'bg-emerald-50/80 border-emerald-200'
              : liveDistanceMeters !== null && !isInsideGeofence
              ? 'bg-red-50/80 border-red-200'
              : 'bg-[#F8FAFC] border-[#E2E8F0]'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {liveDistanceMeters !== null && !isInsideGeofence ? (
                <ShieldAlert className="w-4 h-4 text-[#991B1B] shrink-0" strokeWidth={1.75} />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.75} />
              )}
              <span className="text-sm font-bold text-[#172033]">
                Geo-Fenced Check-In &mdash; {activeGeoEvent.title} ({activeGeoEvent.geofence_radius_m || 150}m radius)
              </span>
              {liveDistanceMeters !== null && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums border ${
                    isInsideGeofence
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-red-100 text-red-800 border-red-300'
                  }`}
                >
                  {isInsideGeofence
                    ? `Inside Zone · ${liveDistanceMeters}m away`
                    : `Outside Zone · ${liveDistanceMeters}m away`}
                </span>
              )}
            </div>
            <p className="text-xs text-[#475569]">
              Venue: <strong className="font-semibold text-[#172033]">{activeGeoEvent.venue}</strong>.{' '}
              {geoError
                ? geoError
                : liveDistanceMeters !== null
                ? isInsideGeofence
                  ? 'Your GPS location is verified within the venue zone. You can scan QR or enter the 6-digit code now.'
                  : `Move within ${activeGeoEvent.geofence_radius_m || 150}m of the venue and refresh GPS before checking in.`
                : 'Your browser will ask for Location access when you check in, or tap Verify My Location now.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => captureVolunteerGps({ forceFresh: true }).catch(() => {})}
            disabled={locatingGps}
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
          >
            {locatingGps ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            {locatingGps ? 'Locating...' : geoCoords ? 'Refresh GPS' : 'Verify My Location'}
          </button>
        </div>
      )}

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
                    {String(a.event_date).slice(0, 10)} &middot; {a.venue}
                  </div>
                  {a.geofence_verified &&
                    a.checkin_distance_m !== null &&
                    a.checkin_distance_m !== undefined && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 mt-0.5 tabular-nums">
                        <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                        GPS Verified ({a.checkin_distance_m}m)
                      </div>
                    )}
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
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {attendanceHistory.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <EmptyState
                      icon={QrCode}
                      title="No Attendance Records Yet"
                      description="Scan an event QR code or enter the rotating check-in code above to record your attendance."
                    />
                  </td>
                </tr>
              ) : (
                attendanceHistory.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0F172A]">{a.title}</td>
                    <td className="py-3 px-4 text-xs text-[#475569] tabular-nums">
                      <div>
                        {String(a.event_date).slice(0, 10)} &middot; {a.venue}
                      </div>
                      {a.geofence_verified &&
                        a.checkin_distance_m !== null &&
                        a.checkin_distance_m !== undefined && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                            <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                            GPS {a.checkin_distance_m}m
                          </span>
                        )}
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
