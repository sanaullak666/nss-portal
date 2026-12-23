import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  MapPin,
  Send,
  X
} from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import EmptyState from '../../components/ui/EmptyState';
import GlassModal from '../../components/ui/GlassModal';
import ModernTextarea from '../../components/ui/ModernTextarea';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';
import SlidingTabTable from '@/components/ui/sliding-tab-table';

const APP_STATUS_STYLES = {
  pending: 'bg-amber-50 text-[#D97706] border-amber-200',
  approved: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  rejected: 'bg-red-50 text-[#DC2626] border-red-200'
};

export default function VolunteerOdPage() {
  const [eligibleOpenWindows, setEligibleOpenWindows] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [applyTarget, setApplyTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/od/volunteer/opportunities', { background: silent });
      setEligibleOpenWindows(res.data?.eligibleOpenWindows || []);
      setMyApplications(res.data?.myApplications || []);
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load On-Duty (OD) opportunities.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useAutoRefresh(() => loadData({ silent: true }), { enabled: !applyTarget && !submitting });

  const openApplyModal = (win) => {
    setReason('');
    setApplyTarget(win);
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!applyTarget) return;
    setSubmitting(true);
    try {
      const res = await api.post(`/od/volunteer/windows/${applyTarget.window_id}/apply`, {
        reason
      });
      notify.success(res.data?.message || 'OD application submitted successfully.');
      setApplyTarget(null);
      await loadData();
    } catch (err) {
      notify.error(err.response?.data?.error || 'Unable to submit OD application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          {
            label: `${eligibleOpenWindows.length} Open Eligible Event${eligibleOpenWindows.length === 1 ? '' : 's'}`,
            tone: eligibleOpenWindows.length > 0 ? 'success' : 'neutral',
            dot: eligibleOpenWindows.length > 0
          },
          { label: `${myApplications.length} Submitted Application${myApplications.length === 1 ? '' : 's'}` }
        ]}
        title="On-Duty (OD) Applications"
        subtitle="Apply for NSS On-Duty consideration on open events where your attendance is officially verified as PRESENT."
      />

      <AlertBanner type="error">{error}</AlertBanner>

      {/* V14 Bento OD Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Open Eligible Windows"
          value={eligibleOpenWindows.length}
          subtext="Verified present & ready to apply"
          icon={FileCheck2}
          accent="crimson"
        />
        <StatCard
          label="Pending Review"
          value={myApplications.filter((a) => a.application?.status === 'pending').length}
          subtext="Awaiting admin approval"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Approved ODs"
          value={myApplications.filter((a) => a.application?.status === 'approved').length}
          subtext="Official On-Duty clearances"
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Open Eligible Events Section */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEEB] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033]">
              Open OD Windows (Verified Attendance Eligible)
            </h2>
            <p className="text-xs text-[#646D67] mt-0.5">
              Only currently open OD windows for events where your attendance is recorded as PRESENT appear below.
            </p>
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={3} columns={4} />
        ) : eligibleOpenWindows.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="No Open Eligible OD Events Right Now"
            description="Events will appear here when an administrator opens an OD application window and your attendance is marked PRESENT (verified)."
          />
        ) : (
          <div className="divide-y divide-[#ECEEEB]">
            {eligibleOpenWindows.map((item) => (
              <div
                key={item.window_id}
                className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F5F6F5]/75 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#15803D] border border-emerald-200 text-xs font-semibold">
                      PRESENT Eligible
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-semibold">
                      {item.event_unit_number || 'ALL UNITS'}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#172033]">{item.event_title}</h3>
                  <div className="flex flex-wrap gap-3 text-xs text-[#64748B] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" /> Event Date: {item.event_date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {item.event_venue}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#991B1B] font-semibold">
                      <Clock className="w-3.5 h-3.5" /> OD Deadline: {item.closing_display}
                    </span>
                  </div>
                  {item.instructions && (
                    <p className="text-xs text-[#475569] mt-1">{item.instructions}</p>
                  )}
                </div>

                <div className="shrink-0">
                  {item.application ? (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border ${
                        APP_STATUS_STYLES[item.application.status] || APP_STATUS_STYLES.pending
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" /> Status: {item.application.status}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openApplyModal(item)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors shadow-xs"
                    >
                      <Send className="w-4 h-4" /> Apply for OD
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Application History (Preserved after closure) */}
      {loading ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB]">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033]">My OD Application History</h2>
          </div>
          <TableSkeleton rows={3} columns={4} />
        </div>
      ) : myApplications.length === 0 ? (
        <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#ECEEEB]">
            <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033]">
              My OD Application History (0)
            </h2>
          </div>
          <EmptyState
            icon={Clock}
            title="No OD Applications Submitted Yet"
            description="Your submitted On-Duty requests, approval status, and administrative remarks will appear here even after windows close."
          />
        </div>
      ) : (
        <SlidingTabTable
          title={`My OD Application History (${myApplications.length})`}
          description="Your submitted On-Duty requests, approval status, and administrative remarks."
          tabs={[
            { value: 'all', label: 'All' },
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' }
          ]}
          rows={myApplications.map((item) => ({
            ...item,
            id: item.application.id,
            status: item.application.status
          }))}
          emptyMessage="No OD applications match this status."
          renderMobileCard={(item) => (
            <div className="p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-[#172033]">{item.event_title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {item.event_date} &middot; {item.event_venue} &middot; {item.window_status_label}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                    APP_STATUS_STYLES[item.application.status] || APP_STATUS_STYLES.pending
                  }`}
                >
                  {item.application.status}
                </span>
              </div>
              {item.application.reason && (
                <div className="text-xs text-[#475569]">
                  <strong className="text-[#172033]">Your Note:</strong> {item.application.reason}
                </div>
              )}
              <div className="text-xs text-[#64748B] flex flex-wrap gap-2 tabular-nums">
                <span>
                  Applied:{' '}
                  {new Date(item.application.applied_at).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata'
                  })}
                </span>
                {item.application.decided_at && (
                  <span>
                    &middot; Reviewed by {item.application.decided_by_name || 'Admin'}
                  </span>
                )}
              </div>
              {item.application.admin_remarks && (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#172033]">
                  <strong>Admin Remarks:</strong> {item.application.admin_remarks}
                </div>
              )}
            </div>
          )}
          columns={[
            {
              key: 'event',
              header: 'Event & Window',
              cell: (item) => (
                <div>
                  <div className="font-semibold text-[#172033]">{item.event_title}</div>
                  <div className="text-xs text-[#64748B] tabular-nums">
                    {item.event_date} &middot; {item.event_venue} &middot; {item.window_status_label}
                  </div>
                </div>
              )
            },
            {
              key: 'notes',
              header: 'Note / Remarks',
              cell: (item) => (
                <div className="text-xs space-y-1 max-w-xs">
                  {item.application.reason ? (
                    <div className="text-[#475569]">{item.application.reason}</div>
                  ) : (
                    <span className="text-[#94A3B8]">No note</span>
                  )}
                  {item.application.admin_remarks && (
                    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 text-[#172033]">
                      <strong>Remarks:</strong> {item.application.admin_remarks}
                    </div>
                  )}
                </div>
              )
            },
            {
              key: 'timeline',
              header: 'Timeline',
              hideOnMobile: true,
              cell: (item) => (
                <div className="text-xs text-[#64748B] tabular-nums space-y-0.5">
                  <div>
                    Applied:{' '}
                    {new Date(item.application.applied_at).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata'
                    })}
                  </div>
                  {item.application.decided_at && (
                    <div>
                      Reviewed by {item.application.decided_by_name || 'Admin'}
                    </div>
                  )}
                </div>
              )
            },
            {
              key: 'status',
              header: 'Status',
              align: 'right',
              cell: (item) => (
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                    APP_STATUS_STYLES[item.application.status] || APP_STATUS_STYLES.pending
                  }`}
                >
                  {item.application.status}
                </span>
              )
            }
          ]}
        />
      )}

      {/* Apply Modal */}
      <GlassModal
        open={Boolean(applyTarget)}
        onClose={() => !submitting && setApplyTarget(null)}
        busy={submitting}
        title="Apply for On-Duty (OD)"
        subtitle={applyTarget?.event_title || ''}
        size="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setApplyTarget(null)}
              className="px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vol-od-apply-form"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] sm:min-h-[40px] rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? 'Submitting...' : 'Submit OD Application'}
            </button>
          </div>
        }
      >
        {applyTarget && (
          <>
            <div className="rounded-xl bg-[#F8FAFC]/90 border border-[#E2E8F0] p-3 text-xs space-y-1 text-[#475569] tabular-nums">
              <div>
                <strong className="text-[#172033]">Event Date:</strong> {applyTarget.event_date} (
                {applyTarget.event_start_time} &ndash; {applyTarget.event_end_time})
              </div>
              <div>
                <strong className="text-[#172033]">Venue:</strong> {applyTarget.event_venue}
              </div>
              <div>
                <strong className="text-[#15803D]">Attendance Status:</strong> PRESENT (Verified)
              </div>
              <div>
                <strong className="text-[#991B1B]">Deadline:</strong> {applyTarget.closing_display}
              </div>
            </div>

            <form id="vol-od-apply-form" onSubmit={handleApplySubmit} className="space-y-4">
              <ModernTextarea
                id="od_apply_reason"
                name="reason"
                label="Class / Department Note"
                hint="Optional"
                rows={3}
                placeholder="Mention hour/period missed, subject code, or faculty note if applicable..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </form>
          </>
        )}
      </GlassModal>
    </div>
  );
}
