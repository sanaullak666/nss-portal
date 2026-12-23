import { useCallback, useEffect, useState } from 'react';
import { Award, Download, Loader2, Mail, Settings } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernCheckbox from '../../components/ui/ModernCheckbox';
import ModernSelect from '../../components/ui/ModernSelect';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';
import FacetDataTable from '@/components/ui/facet-data-table';

export default function CertificatesManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [data, setData] = useState({
    requiredAttendancePct: 75,
    completionEligibleCount: 0,
    events: [],
    certificates: []
  });
  const [selectedEventId, setSelectedEventId] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [reqPctInput, setReqPctInput] = useState('75');
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [confirmKind, setConfirmKind] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/certificates/manage', { background: silent });
        setData(res.data);
        if (!silent) {
          setReqPctInput(String(res.data?.requiredAttendancePct || 75));
        }
        if (res.data?.events?.length > 0 && !selectedEventId) {
          setSelectedEventId(String(res.data.events[0].id));
        }
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load certificates.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedEventId]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoRefresh(() => loadData({ silent: true }), { enabled: !issuing });

  const handleSaveRequiredPct = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.patch('/portal-settings/required-attendance', {
        requiredAttendancePct: Number(reqPctInput)
      });
      const msg = `Required NSS completion attendance updated to ${res.data.requiredAttendancePct}%.`;
      setNotice(msg);
      notify.success(msg);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update required attendance percentage.';
      setError(msg);
      notify.error(msg);
    }
  };

  const executeBulkIssueEvent = async () => {
    if (!selectedEventId) return;
    setError('');
    setNotice('');
    setIssuing(true);
    try {
      const res = await api.post(`/certificates/issue/event/${selectedEventId}`, { sendEmail });
      const msg = `Issued ${res.data.issuedCount} event certificate(s). Emailed: ${res.data.emailedCount}, Failed: ${res.data.emailFailures}.`;
      setNotice(msg);
      if (res.data.emailFailures > 0) {
        notify.warning(msg);
      } else {
        notify.success(msg);
      }
      setConfirmKind(null);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to issue event certificates.';
      setError(msg);
      notify.error(msg);
    } finally {
      setIssuing(false);
    }
  };

  const executeBulkIssueCompletion = async () => {
    setError('');
    setNotice('');
    setIssuing(true);
    try {
      const res = await api.post('/certificates/issue/completion', { sendEmail });
      const msg = `Issued ${res.data.issuedCount} completion certificate(s). Emailed: ${res.data.emailedCount}, Failed: ${res.data.emailFailures}.`;
      setNotice(msg);
      if (res.data.emailFailures > 0) {
        notify.warning(msg);
      } else {
        notify.success(msg);
      }
      setConfirmKind(null);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to issue completion certificates.';
      setError(msg);
      notify.error(msg);
    } finally {
      setIssuing(false);
    }
  };

  const handleBulkIssueEvent = () => {
    if (!selectedEventId) return;
    setConfirmKind('event');
  };

  const handleBulkIssueCompletion = () => {
    setConfirmKind('completion');
  };

  const handleEmailSingle = async (certId) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/certificates/${certId}/email`);
      const msg = 'Certificate PDF emailed to volunteer.';
      setNotice(msg);
      notify.success(msg);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to email certificate.';
      setError(msg);
      notify.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: `Target: ${data.requiredAttendancePct}% Attendance` },
          { label: `${data.completionEligibleCount} Eligible`, tone: 'success' },
          { label: `${data.certificates.length} Issued` }
        ]}
        title="Certificates Issuance & Verification"
        subtitle="Bulk issue verified event participation or NSS completion certificates and email PDFs to volunteers."
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* V14 Bento Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Issued Certificates"
          value={data.certificates.length}
          subtext="Event & completion records"
          icon={Award}
          accent="crimson"
        />
        <StatCard
          label="Completion Eligible"
          value={data.completionEligibleCount}
          subtext={`Volunteers at ${data.requiredAttendancePct}%+ attendance`}
          icon={Mail}
          tone="emerald"
        />
        <StatCard
          label="Attendance Target"
          value={`${data.requiredAttendancePct}%`}
          subtext="Minimum attendance for completion"
          icon={Settings}
          tone="navy"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bulk Event Certificates */}
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" strokeWidth={1.6} />
            </div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033]">
              Bulk Issue Event Certificates
            </h2>
          </div>
          <ModernSelect
            id="cert_event"
            name="selectedEventId"
            label="Select Verified Event"
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            placeholder={data.events.length === 0 ? 'No events available' : 'Search & select an event'}
            searchable
            disabled={data.events.length === 0}
            options={data.events.map((ev) => ({
              value: String(ev.id),
              label: `${ev.title} (${ev.event_date})`
            }))}
          />
          <ModernCheckbox
            id="cert_send_email"
            name="sendEmail"
            variant="switch"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
            label="Email PDF certificates to volunteers in batches"
          />
          <button
            type="button"
            disabled={issuing || !selectedEventId}
            onClick={handleBulkIssueEvent}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
          >
            {issuing && <Loader2 className="w-4 h-4 animate-spin" />}
            {issuing ? 'Processing...' : 'Issue Event Certificates (Verified Attendees)'}
          </button>
        </div>

        {/* Completion Certificates + Admin Hours Setting */}
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-[#15803D] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4" strokeWidth={1.6} />
              </div>
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033] tabular-nums">
                Completion Certificates ({data.completionEligibleCount} Eligible)
              </h2>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-[#475569]">
            Volunteers achieving{' '}
            <strong className="font-semibold text-[#172033]">
              {data.requiredAttendancePct}% attendance
            </strong>{' '}
            across finalized events qualify for the official completion certificate.
          </p>
          <button
            type="button"
            disabled={issuing}
            onClick={handleBulkIssueCompletion}
            className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#15803D] hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
          >
            {issuing ? 'Processing...' : 'Issue Eligible Completion Certificates'}
          </button>

          {isAdmin && (
            <form
              onSubmit={handleSaveRequiredPct}
              className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-3"
            >
              <div className="flex-1 min-w-[180px]">
                <FloatingInput
                  id="req_pct_input"
                  name="required_attendance_pct"
                  type="number"
                  min="1"
                  max="100"
                  label="Required Attendance (%)"
                  value={reqPctInput}
                  onChange={(e) => setReqPctInput(e.target.value)}
                  icon={Settings}
                  inputClassName="font-mono tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] px-5 py-2.5 rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shrink-0 shadow-xs"
              >
                Save Target %
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Issued Certificates Table & Mobile Cards */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-base tabular-nums">
          Issued Certificates ({data.certificates.length})
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[#ECEEEB]">
          {loading ? (
            <TableSkeleton rows={4} mobileOnly />
          ) : data.certificates.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No Certificates Issued Yet"
              description="Use the bulk event or completion issuance cards above to generate official certificates."
            />
          ) : (
            data.certificates.map((c) => (
              <div key={c.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0F172A] text-sm">{c.volunteer_name}</div>
                    <div className="text-xs font-mono text-[#0F1F5C] mt-0.5">{c.verification_code}</div>
                    <div className="text-xs text-[#64748B] font-mono">
                      {c.unit_number} &middot; {c.reg_code}
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold capitalize">
                    {c.type}
                  </span>
                </div>
                {c.event_title && <div className="text-xs text-[#475569]">{c.event_title}</div>}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-[#64748B] tabular-nums">
                    Issued: {String(c.issued_on).slice(0, 10)}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/api/certificates/${c.id}/download`}
                      className="inline-flex items-center justify-center gap-1 px-3.5 min-h-[44px] rounded-full bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => handleEmailSingle(c.id)}
                      className="inline-flex items-center justify-center gap-1 px-3.5 min-h-[44px] rounded-full border border-[#E2E8F0] text-xs font-semibold text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" strokeWidth={1.5} /> Email
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Facet Data Table */}
        <div className="hidden md:block p-4">
          {loading ? (
            <TableSkeleton rows={5} columns={5} desktopOnly />
          ) : data.certificates.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No Certificates Issued Yet"
              description="Use the bulk event or completion issuance cards above to generate official certificates."
            />
          ) : (
            <FacetDataTable
              caption="Issued Certificates"
              data={data.certificates}
              pageSize={8}
              className="border-0 shadow-none p-0"
              searchKeys={['verification_code', 'volunteer_name', 'reg_code', 'unit_number', 'event_title', 'type']}
              columns={[
                {
                  key: 'verification_code',
                  header: 'Code',
                  sortable: true,
                  cell: (c) => (
                    <span className="font-mono text-xs font-semibold text-[#0F1F5C] tabular-nums">
                      {c.verification_code}
                    </span>
                  )
                },
                {
                  key: 'volunteer_name',
                  header: 'Volunteer',
                  sortable: true,
                  cell: (c) => (
                    <div>
                      <div className="font-semibold text-[#0F172A]">{c.volunteer_name}</div>
                      <div className="text-xs text-[#64748B] font-mono">{c.reg_code}</div>
                    </div>
                  )
                },
                {
                  key: 'unit_number',
                  header: 'Unit',
                  facet: true,
                  cell: (c) => (
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-semibold">
                      {c.unit_number}
                    </span>
                  )
                },
                {
                  key: 'type',
                  header: 'Type / Event',
                  facet: true,
                  cell: (c) => (
                    <div className="text-xs text-[#475569]">
                      <span className="capitalize font-semibold text-emerald-700">{c.type}</span>
                      {c.event_title ? ` — ${c.event_title}` : ''}
                    </div>
                  )
                },
                {
                  key: 'issued_on',
                  header: 'Issued On',
                  sortable: true,
                  cell: (c) => (
                    <span className="text-xs text-[#64748B] tabular-nums">
                      {String(c.issued_on).slice(0, 10)}
                    </span>
                  )
                },
                {
                  key: 'id',
                  header: 'Actions',
                  align: 'right',
                  cell: (c) => (
                    <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                      <a
                        href={`/api/certificates/${c.id}/download`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C81E2B] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors duration-150"
                      >
                        <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => handleEmailSingle(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5" strokeWidth={1.5} /> Email
                      </button>
                    </div>
                  )
                }
              ]}
            />
          )}
        </div>
      </div>

      <ConfirmationModal
        open={Boolean(confirmKind)}
        onClose={() => !issuing && setConfirmKind(null)}
        onConfirm={() =>
          confirmKind === 'event' ? executeBulkIssueEvent() : executeBulkIssueCompletion()
        }
        loading={issuing}
        variant="primary"
        icon={Award}
        title={
          confirmKind === 'event'
            ? 'Issue Event Participation Certificates?'
            : 'Issue Eligible Completion Certificates?'
        }
        description={
          confirmKind === 'event'
            ? 'Certificates will be generated for all verified attendees of the selected event.'
            : `Completion certificates will be generated for ${data.completionEligibleCount} eligible volunteers meeting ${data.requiredAttendancePct}% event attendance.`
        }
        confirmLabel="Issue Certificates"
        details={
          <div>
            Email delivery:{' '}
            <strong className="text-[#172033]">
              {sendEmail ? 'Enabled (batch email PDFs)' : 'Disabled (portal download only)'}
            </strong>
          </div>
        }
      />
    </div>
  );
}
