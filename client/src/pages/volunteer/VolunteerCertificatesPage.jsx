import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink, Loader2 } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';
import TableSkeleton from '../../components/ui/TableSkeleton';

export default function VolunteerCertificatesPage() {
  const toast = useToast();
  const [data, setData] = useState({
    attendancePercentage: 0,
    attendedEvents: 0,
    totalEvents: 0,
    hasAttendanceData: false,
    requiredAttendancePct: 75,
    completionEligible: false,
    certificates: [],
    eligibleEvents: []
  });
  const [loading, setLoading] = useState(true);
  const [claimingEventId, setClaimingEventId] = useState(null);
  const [claimingCompletion, setClaimingCompletion] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCerts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/certificates/my', { background: silent });
      setData(res.data);
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load certificates.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCerts();
  }, [loadCerts]);

  useAutoRefresh(() => loadCerts({ silent: true }));

  const claimEventCert = async (eventId) => {
    setError('');
    setNotice('');
    setClaimingEventId(eventId);
    try {
      await api.post(`/certificates/claim/event/${eventId}`);
      const msg = 'Event certificate issued! You can now download it.';
      setNotice(msg);
      toast.success(msg, 'Certificate Issued');
      await loadCerts();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate event certificate.';
      setError(msg);
      toast.error(msg, 'Generation Failed');
    } finally {
      setClaimingEventId(null);
    }
  };

  const claimCompletionCert = async () => {
    setError('');
    setNotice('');
    setClaimingCompletion(true);
    try {
      await api.post('/certificates/claim/completion');
      const msg = 'NSS Completion Certificate issued!';
      setNotice(msg);
      toast.success(msg, 'Completion Certificate Issued');
      await loadCerts();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate completion certificate.';
      setError(msg);
      toast.error(msg, 'Generation Failed');
    } finally {
      setClaimingCompletion(false);
    }
  };

  const currentPct = data.hasAttendanceData ? Number(data.attendancePercentage || 0) : 0;
  const targetPct = Number(data.requiredAttendancePct || 75);
  const progressPct = Math.min(100, Math.round((currentPct / targetPct) * 100));

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          {
            label: data.hasAttendanceData
              ? `${currentPct}% Attendance (Target: ${targetPct}%)`
              : `Target: ${targetPct}% Attendance`,
            tone: data.hasAttendanceData && currentPct >= targetPct ? 'success' : 'neutral'
          },
          { label: `${data.certificates?.length || 0} Issued` }
        ]}
        title="My NSS Certificates"
        subtitle="Download verified event participation certificates and generate your Pondicherry University NSS completion certificate."
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* V14 Featured Crimson Completion Progress Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white p-6 shadow-[0_12px_28px_-6px_rgba(153,27,27,0.38)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
              NSS Completion Progress
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-white mt-1">
              {data.hasAttendanceData ? `${currentPct}% Attendance` : 'No Attendance Data Yet'}{' '}
              <span className="text-sm sm:text-base font-mono text-white/85">
                ({data.attendedEvents || 0} / {data.totalEvents || 0} Events · Target {targetPct}%)
              </span>
            </div>
          </div>
          {data.completionEligible && (
            <button
              type="button"
              disabled={claimingCompletion}
              onClick={claimCompletionCert}
              className="inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-full bg-white hover:bg-slate-100 disabled:opacity-60 text-[#991B1B] text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
            >
              {claimingCompletion && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {claimingCompletion ? 'Generating...' : 'Generate Completion Certificate'}
            </button>
          )}
        </div>
        <div className="w-full h-3 rounded-full bg-white/25 overflow-hidden">
          <div
            className="h-full rounded-full bg-white transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Claimable Event Certificates */}
      {data.eligibleEvents?.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-3">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Ready to Generate (Verified Event Attendance)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.eligibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-[#0F172A] text-sm">{ev.title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {String(ev.event_date).slice(0, 10)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={claimingEventId === ev.id}
                  onClick={() => claimEventCert(ev.id)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0 transition-colors duration-150"
                >
                  {claimingEventId === ev.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {claimingEventId === ev.id ? 'Generating...' : 'Generate'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Issued Certificates */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base tabular-nums">
          Issued Certificates ({data.certificates?.length || 0})
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {loading ? (
            <TableSkeleton rows={3} columns={3} />
          ) : data.certificates?.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No Certificates Issued Yet"
              description="Attend verified NSS events to unlock participation and completion certificates."
            />
          ) : (
            data.certificates.map((cert) => (
              <div
                key={cert.id}
                className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold capitalize">
                      {cert.type}
                    </span>
                    <span className="font-semibold text-[#0F172A] text-sm">
                      {cert.type === 'completion'
                        ? 'NSS Completion Certificate'
                        : cert.event_title}
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-1 tabular-nums">
                    Code: <code className="font-mono font-semibold text-[#0F1F5C]">{cert.verification_code}</code>{' '}
                    &middot; Issued: {String(cert.issued_on).slice(0, 10)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/verify/${cert.verification_code}`}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] transition-colors duration-150"
                  >
                    Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                  <a
                    href={`/api/certificates/${cert.id}/download`}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors duration-150"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> Download PDF
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
