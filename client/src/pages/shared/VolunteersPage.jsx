import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  MailCheck,
  Search,
  UserCheck,
  Users
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ApplicantProfileDrawer from '../../components/ui/ApplicantProfileDrawer';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import ModernSelect from '../../components/ui/ModernSelect';
import NoSearchResults from '../../components/ui/NoSearchResults';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';
import { Button } from '@/components/ui/button';

function parseListValue(val) {
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [];
      } catch (e) {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function formatDobForInput(val) {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export default function VolunteersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [constants, setConstants] = useState(null);
  const [volunteers, setVolunteers] = useState([]);
  const [availableBatches, setAvailableBatches] = useState(['2026-2028', '2027-2029']);
  const [attendanceByRegCode, setAttendanceByRegCode] = useState({});
  const [totalSelectedCount, setTotalSelectedCount] = useState(0);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalCount: 0 });
  const [filters, setFilters] = useState({
    search: '',
    batch: '',
    unit: '',
    department: '',
    course: '',
    year_of_study: '',
    page: 1
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewReg, setViewReg] = useState(null);
  const [reissuing, setReissuing] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadMeta = useCallback(async ({ silent = false } = {}) => {
    try {
      const cRes = await api.get('/constants', { background: silent });
      setConstants(cRes.data?.constants || null);
    } catch (e) {}
  }, []);

  const loadVolunteers = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const params = { statusFilter: 'Selected', limit: 20 };
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== '' && v !== null && v !== undefined) params[k] = v;
        });

        const [appRes, repRes] = await Promise.all([
          api.get('/applicants', { params, background: silent }),
          api
            .get('/dashboard/attendance-report', {
              params: !isAdmin ? {} : filters.unit ? { unit: filters.unit } : {},
              background: silent
            })
            .catch(() => null)
        ]);

        const list = appRes.data?.registrations || [];
        setVolunteers(list);
        setTotalSelectedCount(appRes.data?.selectionStats?.totalSelected || 0);
        setPagination(appRes.data?.pagination || { currentPage: 1, totalPages: 1, totalCount: 0 });

        const serverBatches = appRes.data?.batches || [];
        const mergedBatches = Array.from(
          new Set(['2026-2028', '2027-2029', ...serverBatches])
        ).sort();
        setAvailableBatches(mergedBatches);

        if (repRes?.data?.volunteerReports) {
          const map = {};
          repRes.data.volunteerReports.forEach((vr) => {
            if (vr.reg_code) map[vr.reg_code] = vr;
          });
          setAttendanceByRegCode(map);
        }
      } catch (err) {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load volunteers.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [filters, isAdmin]
  );

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadVolunteers();
  }, [loadVolunteers]);

  useAutoRefresh(() => loadVolunteers({ silent: true }), {
    enabled: !viewReg && !confirmState
  });

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? value : 1
    }));
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      batch: '',
      unit: '',
      department: '',
      course: '',
      year_of_study: '',
      page: 1
    });
  };

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.batch ||
      filters.unit ||
      filters.department ||
      filters.course ||
      filters.year_of_study
  );

  const batchCounts = useMemo(() => {
    let b2026 = 0;
    let b2027 = 0;
    volunteers.forEach((v) => {
      if (v.batch === '2026-2028') b2026 += 1;
      else if (v.batch === '2027-2029') b2027 += 1;
    });
    return { b2026, b2027 };
  }, [volunteers]);

  const openDetails = async (reg) => {
    try {
      const res = await api.get(`/applicants/${reg.id}`);
      if (res.data?.registration) {
        setViewReg(res.data.registration);
        return;
      }
    } catch (e) {}
    setViewReg(reg);
  };

  const handleResendCredentials = (reg) => {
    setConfirmState({
      title: 'Re-issue Temporary Login Credentials?',
      description: `Generate a fresh temporary password and email it to ${reg.applicant_name} (${reg.email}). They will be required to change it on sign in.`,
      variant: 'primary',
      confirmLabel: 'Send Temporary Password',
      details: (
        <div className="text-[13px] font-medium space-y-1">
          <div>
            UID: <span className="font-mono text-[#991B1B]">{reg.registration_id}</span>
          </div>
          <div>Unit: {reg.unit_number} · Batch: {reg.batch || '—'}</div>
        </div>
      ),
      action: async () => {
        setConfirmBusy(true);
        setReissuing(true);
        try {
          const res = await api.post(`/applicants/${reg.id}/resend-credentials`);
          const msg = res.data?.message || 'Credentials email sent.';
          setNotice(msg);
          notify.success(msg);
          setConfirmState(null);
          await loadVolunteers({ silent: true });
        } catch (err) {
          const msg = err.response?.data?.error || 'Failed to resend credentials.';
          setError(msg);
          notify.error(msg);
        } finally {
          setConfirmBusy(false);
          setReissuing(false);
        }
      }
    });
  };

  const unitParam = !isAdmin ? user?.unit_number : filters.unit;
  const exportSelectedUrl = `/api/applicants/export/excel?type=selected${
    unitParam ? `&unit=${encodeURIComponent(unitParam)}` : ''
  }`;
  const exportHoursUrl = `/api/dashboard/export-hours${
    unitParam ? `?unit=${encodeURIComponent(unitParam)}` : ''
  }`;

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: isAdmin ? 'Scope: All NSS Units' : `Scope: ${user?.unit_number}` },
          { label: 'Approved & Active Volunteers', tone: 'success', dot: true }
        ]}
        title={isAdmin ? 'Selected NSS Volunteers' : `${user?.unit_number} Volunteers`}
        subtitle="Manage approved volunteers across the 2026–2028 and 2027–2029 batches, monitor attendance standing, and export rosters."
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <a href={exportSelectedUrl}>
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" /> Export Roster Excel
              </a>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <a href={exportHoursUrl}>
                <Download className="w-4 h-4 text-[#0F1F5C]" /> Export Hours &amp; %
              </a>
            </Button>
          </>
        }
      />

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Approved Volunteers"
          value={totalSelectedCount}
          subtext="Active selected portal roster"
          icon={Users}
          tone="emerald"
        />
        <StatCard
          label="2026–2028 Batch (Shown)"
          value={batchCounts.b2026}
          subtext="Claimed & approved UID batch"
          icon={Award}
          accent="crimson"
        />
        <StatCard
          label="2027–2029 Batch (Shown)"
          value={batchCounts.b2027}
          subtext="2027 intake volunteer batch"
          icon={UserCheck}
          tone="navy"
        />
      </div>

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {/* Filters */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.6}
            />
            <input
              type="text"
              placeholder="Search name, UID, email, reg no"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="w-full h-[46px] sm:h-[42px] rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B] pl-9 pr-3 text-[16px] sm:text-[15px] text-[#172033] placeholder-[#64748B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={filters.batch}
            onChange={(e) => updateFilter('batch', e.target.value)}
            options={[
              { value: '', label: 'All Batches' },
              ...availableBatches.map((b) => ({ value: b, label: `Batch ${b}` }))
            ]}
          />

          {isAdmin && (
            <ModernSelect
              highlightActive
              value={filters.unit}
              onChange={(e) => updateFilter('unit', e.target.value)}
              options={[
                { value: '', label: 'All NSS Units' },
                ...(constants?.UNITS || []).map((u) => ({ value: u, label: u }))
              ]}
            />
          )}

          <ModernSelect
            highlightActive
            searchable
            value={filters.department}
            onChange={(e) => updateFilter('department', e.target.value)}
            options={[
              { value: '', label: 'All Departments' },
              ...(constants?.DEPARTMENTS || []).map((d) => ({ value: d, label: d }))
            ]}
          />

          <ModernSelect
            highlightActive
            searchable
            value={filters.course}
            onChange={(e) => updateFilter('course', e.target.value)}
            options={[
              { value: '', label: 'All Courses' },
              ...(constants?.COURSES || []).map((c) => ({ value: c, label: c }))
            ]}
          />

          <ModernSelect
            highlightActive
            value={filters.year_of_study}
            onChange={(e) => updateFilter('year_of_study', e.target.value)}
            options={[
              { value: '', label: 'All Years' },
              ...(constants?.YEAR_OF_STUDY || []).map((y) => ({ value: y, label: y }))
            ]}
          />
        </div>
      </div>

      {/* Volunteer Roster */}
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={6} />
          </div>
        ) : volunteers.length === 0 ? (
          hasActiveFilters ? (
            <NoSearchResults
              title="No Volunteers Match Filters"
              description="Try clearing or adjusting your batch, unit, or search filter."
              onReset={resetFilters}
            />
          ) : (
            <EmptyState
              icon={Users}
              title="No Selected Volunteers Yet"
              description="Approved applicants and approved 2026–2028 UID claims will appear here."
            />
          )
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#ECEEEB]">
              {volunteers.map((v) => {
                const att = attendanceByRegCode[v.registration_id];
                return (
                  <div key={v.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-[#172033] truncate">
                          {v.applicant_name}
                        </div>
                        <div className="text-[13px] font-medium tabular-nums mt-0.5">
                          <span className="font-mono text-[#991B1B]">{v.registration_id}</span>
                          {' · '}
                          <span className="text-[#0F1F5C]">{v.unit_number}</span>
                        </div>
                        <div className="text-[13px] text-[#475569] mt-0.5">
                          {v.course} · {v.department} ({v.year_of_study})
                        </div>
                        <div className="text-[13px] text-[#64748B] truncate">{v.email}</div>
                      </div>
                      <span className="shrink-0 inline-block px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] tabular-nums">
                        {v.batch || '—'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#475569] bg-[#F8FAFC] rounded-xl px-3 py-2 border border-[#E2E8F0] tabular-nums">
                      <span>
                        Attendance:{' '}
                        <strong className="text-[#172033]">
                          {att?.hasAttendanceData ? `${att.attendancePercentage}%` : '—'}
                        </strong>
                      </span>
                      <span>
                        Hours:{' '}
                        <strong className="text-[#172033]">
                          {parseFloat(v.volunteer_total_hours || 0)}h
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openDetails(v)}
                        className="flex-1 gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Profile
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleResendCredentials(v)}
                        className="flex-1 gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Reset Password
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[13px] font-medium text-[#475569]">
                    <th className="py-3 px-4">UID / Reg ID</th>
                    <th className="py-3 px-4">Volunteer</th>
                    <th className="py-3 px-4">Unit &amp; Dept</th>
                    <th className="py-3 px-4">Batch</th>
                    <th className="py-3 px-4">Attendance</th>
                    <th className="py-3 px-4">Hours</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB] text-[15px]">
                  {volunteers.map((v) => {
                    const att = attendanceByRegCode[v.registration_id];
                    return (
                      <tr key={v.id} className="hover:bg-[#F8FAFC]/70">
                        <td className="py-3 px-4 font-mono text-[14px] font-semibold text-[#991B1B] whitespace-nowrap">
                          {v.registration_id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#172033]">{v.applicant_name}</div>
                          <div className="text-[13px] text-[#64748B]">{v.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#172033]">{v.unit_number}</div>
                          <div className="text-[13px] text-[#64748B]">
                            {v.department} ({v.course})
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[13px] font-medium bg-[#EEF2FF] text-[#0F1F5C] border border-[#C7D2FE] tabular-nums">
                            {v.batch || '—'}
                          </span>
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                          {att?.hasAttendanceData ? (
                            <div>
                              <span className="font-semibold text-[#172033]">
                                {att.attendancePercentage}%
                              </span>
                              <span className="text-[12px] text-[#64748B] ml-1.5">
                                ({att.attendedEvents}/{att.totalEvents})
                              </span>
                            </div>
                          ) : (
                            <span className="text-[13px] text-[#94A3B8]">No data</span>
                          )}
                        </td>
                        <td className="py-3 px-4 tabular-nums whitespace-nowrap text-[#172033]">
                          {parseFloat(v.volunteer_total_hours || 0)}h
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openDetails(v)}
                              className="gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleResendCredentials(v)}
                              className="gap-1.5"
                            >
                              <MailCheck className="w-3.5 h-3.5" /> Credentials
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[13px] font-medium text-[#475569]">
              <span className="tabular-nums">
                Page {pagination.currentPage} of {pagination.totalPages} ({pagination.totalCount} volunteers)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pagination.currentPage <= 1}
                  onClick={() => updateFilter('page', pagination.currentPage - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={pagination.currentPage >= pagination.totalPages}
                  onClick={() => updateFilter('page', pagination.currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <ApplicantProfileDrawer
        open={Boolean(viewReg)}
        applicant={viewReg}
        onClose={() => setViewReg(null)}
        onReissueCredentials={handleResendCredentials}
        reissuing={reissuing}
        formatDob={formatDobForInput}
        parseList={parseListValue}
      />

      <ConfirmationModal
        open={Boolean(confirmState)}
        onClose={() => !confirmBusy && setConfirmState(null)}
        onConfirm={() => confirmState?.action?.()}
        loading={confirmBusy}
        variant={confirmState?.variant || 'primary'}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        details={confirmState?.details || null}
      />
    </div>
  );
}
