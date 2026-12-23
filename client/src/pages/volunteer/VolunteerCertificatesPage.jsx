import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink, Loader2 } from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';
import TableSkeleton from '../../components/ui/TableSkeleton';
import ScrambleText from '@/components/ui/scramble-text';
import SlidingTabTable from '@/components/ui/sliding-tab-table';

export default function VolunteerCertificatesPage() {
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
      notify.success(msg);
      await loadCerts();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate event certificate.';
      setError(msg);
      notify.error(msg);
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
      notify.success(msg);
      await loadCerts();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to generate completion certificate.';
      setError(msg);
      notify.error(msg);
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
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 space-y-3">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#0F172A]">
            Ready to Generate (Verified Event Attendance)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.eligibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-[#F5F6F5] rounded-2xl border border-[#E3E7E4]/80 p-4 flex items-center justify-between gap-3 transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white"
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
      {loading ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-base">
            Issued Certificates
          </div>
          <TableSkeleton rows={3} columns={3} />
        </div>
      ) : data.certificates?.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-base tabular-nums">
            Issued Certificates (0)
          </div>
          <EmptyState
            icon={Award}
            title="No Certificates Issued Yet"
            description="Attend verified NSS events to unlock participation and completion certificates."
          />
        </div>
      ) : (
        <SlidingTabTable
          title={`Issued Certificates (${data.certificates?.length || 0})`}
          description="Filter and download your verified NSS participation and completion certificates."
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'event', label: 'Event' },
            { value: 'completion', label: 'Completion' }
          ]}
          rows={data.certificates}
          getStatus={(cert) => String(cert.type || 'event')}
          emptyMessage="No certificates of this type yet."
          renderMobileCard={(cert) => (
            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold capitalize">
                    {cert.type}
                  </span>
                  <span className="font-semibold text-[#0F172A] text-sm">
                    {cert.type === 'completion' ? 'NSS Completion Certificate' : cert.event_title}
                  </span>
                </div>
                <div className="text-xs text-[#64748B] mt-1 tabular-nums">
                  Code:{' '}
                  <ScrambleText
                    text={cert.verification_code}
                    speed={25}
                    className="font-semibold text-[#0F1F5C]"
                  />{' '}
                  &middot; Issued: {String(cert.issued_on).slice(0, 10)}
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Link
                  to={`/verify/${cert.verification_code}`}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3.5 min-h-[40px] rounded-full border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] transition-colors"
                >
                  Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                </Link>
                <a
                  href={`/api/certificates/${cert.id}/download`}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> Download PDF
                </a>
              </div>
            </div>
          )}
          columns={[
            {
              key: 'title',
              header: 'Certificate',
              cell: (cert) => (
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold capitalize">
                    {cert.type}
                  </span>
                  <span className="font-semibold text-[#0F172A]">
                    {cert.type === 'completion' ? 'NSS Completion Certificate' : cert.event_title}
                  </span>
                </div>
              )
            },
            {
              key: 'code',
              header: 'Verification Code',
              cell: (cert) => (
                <ScrambleText
                  text={cert.verification_code}
                  speed={25}
                  className="text-xs font-semibold text-[#0F1F5C]"
                />
              )
            },
            {
              key: 'issued',
              header: 'Issued On',
              hideOnMobile: true,
              cell: (cert) => (
                <span className="text-xs text-[#64748B] tabular-nums">
                  {String(cert.issued_on).slice(0, 10)}
                </span>
              )
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              cell: (cert) => (
                <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                  <Link
                    to={`/verify/${cert.verification_code}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] transition-colors"
                  >
                    Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                  <a
                    href={`/api/certificates/${cert.id}/download`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> PDF
                  </a>
                </div>
              )
            }
          ]}
        />
      )}
    </div>
  );
}
