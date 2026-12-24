import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink } from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';
import TableSkeleton from '../../components/ui/TableSkeleton';
import ScrambleText from '@/components/ui/scramble-text';
import SlidingTabTable from '@/components/ui/sliding-tab-table';
import { Button } from '@/components/ui/button';

export default function VolunteerCertificatesPage() {
  const [data, setData] = useState({
    attendancePercentage: 0,
    attendedEvents: 0,
    totalEvents: 0,
    hasAttendanceData: false,
    requiredAttendancePct: 75,
    completionCertEnabled: false,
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
            <div className="text-[13px] font-medium uppercase tracking-wider text-white/80">
              NSS Completion Progress
            </div>
            <div className="text-2xl sm:text-3xl font-bold tabular-nums text-white mt-1">
              {data.hasAttendanceData ? `${currentPct}% Attendance` : 'No Attendance Data Yet'}{' '}
              <span className="text-[15px] font-normal text-white/85">
                ({data.attendedEvents || 0} / {data.totalEvents || 0} Events · Target {targetPct}%)
              </span>
            </div>
          </div>
          {data.completionCertEnabled && data.completionEligible && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={claimingCompletion}
              onClick={claimCompletionCert}
              className="border-white text-[#991B1B] shadow-sm"
            >
              {claimingCompletion ? 'Generating...' : 'Generate Completion Certificate'}
            </Button>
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
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F172A]">
            Ready to Generate (Verified Event Attendance)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.eligibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-[#F5F6F5] rounded-2xl border border-[#E3E7E4]/80 p-4 flex items-center justify-between gap-3 transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-white"
              >
                <div>
                  <div className="font-medium text-[#0F172A] text-[15px]">{ev.title}</div>
                  <div className="text-[13px] font-medium text-[#64748B] tabular-nums">
                    {String(ev.event_date).slice(0, 10)}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={claimingEventId === ev.id}
                  onClick={() => claimEventCert(ev.id)}
                  className="shrink-0"
                >
                  {claimingEventId === ev.id ? 'Generating...' : 'Generate'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Issued Certificates */}
      {loading ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-[17px]">
            Issued Certificates
          </div>
          <TableSkeleton rows={3} columns={3} />
        </div>
      ) : data.certificates?.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-[17px] tabular-nums">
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
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] text-[13px] font-medium capitalize">
                    {cert.type}
                  </span>
                  <span className="font-medium text-[#0F172A] text-[15px]">
                    {cert.type === 'completion' ? 'NSS Completion Certificate' : cert.event_title}
                  </span>
                </div>
                <div className="text-[13px] font-medium text-[#64748B] mt-1 tabular-nums">
                  Code:{' '}
                  <ScrambleText
                    text={cert.verification_code}
                    speed={25}
                    className="font-medium text-[#0F1F5C]"
                  />{' '}
                  &middot; Issued: {String(cert.issued_on).slice(0, 10)}
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Button asChild variant="secondary" size="sm" className="flex-1 sm:flex-initial gap-1">
                  <Link to={`/verify/${cert.verification_code}`}>
                    Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                </Button>
                <Button asChild variant="primary" size="sm" className="flex-1 sm:flex-initial gap-1.5">
                  <a href={`/api/certificates/${cert.id}/download`}>
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> Download PDF
                  </a>
                </Button>
              </div>
            </div>
          )}
          columns={[
            {
              key: 'title',
              header: 'Certificate',
              cell: (cert) => (
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] text-[13px] font-medium capitalize">
                    {cert.type}
                  </span>
                  <span className="font-medium text-[#0F172A]">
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
                  className="text-[13px] font-medium text-[#0F1F5C]"
                />
              )
            },
            {
              key: 'issued',
              header: 'Issued On',
              hideOnMobile: true,
              cell: (cert) => (
                <span className="text-[13px] font-medium text-[#64748B] tabular-nums">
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
                  <Button asChild variant="secondary" size="sm" className="gap-1">
                    <Link to={`/verify/${cert.verification_code}`}>
                      Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </Link>
                  </Button>
                  <Button asChild variant="primary" size="sm" className="gap-1.5">
                    <a href={`/api/certificates/${cert.id}/download`}>
                      <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> PDF
                    </a>
                  </Button>
                </div>
              )
            }
          ]}
        />
      )}
    </div>
  );
}
