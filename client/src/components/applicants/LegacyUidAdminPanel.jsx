import { useCallback, useEffect, useState } from 'react';
import { Award, RotateCcw, Search } from 'lucide-react';
import api from '../../api/client';
import notify from '../../lib/toast';
import AlertBanner from '../ui/AlertBanner';
import ConfirmationModal from '../ui/ConfirmationModal';
import EmptyState from '../ui/EmptyState';
import ModernSelect from '../ui/ModernSelect';
import TableSkeleton from '../ui/TableSkeleton';
import { Button } from '@/components/ui/button';

export default function LegacyUidAdminPanel({ units = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'], onResetDone }) {
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ total: 0, claimed: 0, unclaimed: 0 });
  const [filter, setFilter] = useState('all');
  const [unit, setUnit] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);

  const loadLegacyList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/legacy-volunteers', {
        params: { filter, unit, q: search }
      });
      setRows(res.data?.volunteers || []);
      setSummary(res.data?.summary || { total: 0, claimed: 0, unclaimed: 0 });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load legacy 2026-2028 UID records.');
    } finally {
      setLoading(false);
    }
  }, [filter, unit, search]);

  useEffect(() => {
    loadLegacyList();
  }, [loadLegacyList]);

  const handleConfirmReset = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await api.post(`/admin/legacy-volunteers/${encodeURIComponent(resetTarget.uid)}/reset`);
      notify.success(res.data?.message || `Reset UID ${resetTarget.uid}`);
      setResetTarget(null);
      await loadLegacyList();
      if (onResetDone) await onResetDone();
    } catch (err) {
      notify.error(err.response?.data?.error || 'Failed to reset claimed UID.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] p-5 shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-[#172033]">
              2026–2028 Legacy Volunteer UIDs
            </h2>
            <p className="text-[13px] font-medium text-[#64748B]">
              Track claimed vs unclaimed 2026–2028 UIDs and reset any wrongly claimed record.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium">
            <span className="px-3 py-1 rounded-full bg-slate-100 text-[#172033] border border-slate-200 tabular-nums">
              Total: {summary.total}
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums">
              Claimed: {summary.claimed}
            </span>
            <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
              Unclaimed: {summary.unclaimed}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search UID, name, dept, email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-[46px] sm:h-[42px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-[16px] sm:text-[15px] text-[#172033] placeholder-[#64748B]"
            />
          </div>

          <ModernSelect
            highlightActive
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            options={[
              { value: '', label: 'All NSS Units' },
              ...units.map((u) => ({ value: u, label: u }))
            ]}
          />

          <div className="flex items-center gap-2">
            {[
              { id: 'all', label: 'All' },
              { id: 'claimed', label: 'Claimed' },
              { id: 'unclaimed', label: 'Unclaimed' }
            ].map((tab) => (
              <Button
                key={tab.id}
                type="button"
                variant={filter === tab.id ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setFilter(tab.id)}
                className="flex-1"
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <AlertBanner type="error">{error}</AlertBanner>

      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={5} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No Matching Legacy UIDs"
            description="No 2026–2028 records matched the selected filters."
          />
        ) : (
          <>
            {/* Mobile view */}
            <div className="md:hidden divide-y divide-[#ECEEEB]">
              {rows.map((r) => (
                <div key={r.uid} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[14px] font-semibold text-[#991B1B]">{r.uid}</div>
                      <div className="text-[15px] font-semibold text-[#172033]">{r.name}</div>
                      <div className="text-[13px] text-[#475569]">
                        {r.unit_number} &middot; {r.department}
                      </div>
                      {r.claimed_email && (
                        <div className="text-[13px] text-[#64748B] truncate mt-0.5">{r.claimed_email}</div>
                      )}
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${
                        r.claimed_at
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {r.claimed_at ? 'Claimed' : 'Unclaimed'}
                    </span>
                  </div>
                  {r.claimed_at && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => setResetTarget(r)}
                      className="w-full gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset Claim
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop view */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[13px] font-medium text-[#475569]">
                    <th className="py-3 px-4">UID</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Unit</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Claimed Email</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB] text-[15px]">
                  {rows.map((r) => (
                    <tr key={r.uid} className="hover:bg-[#F8FAFC]/70">
                      <td className="py-3 px-4 font-mono text-[14px] font-semibold text-[#991B1B] whitespace-nowrap">
                        {r.uid}
                      </td>
                      <td className="py-3 px-4 text-[#172033]">{r.name}</td>
                      <td className="py-3 px-4 text-[#475569] whitespace-nowrap">{r.unit_number}</td>
                      <td className="py-3 px-4 text-[#475569]">{r.department}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[13px] font-medium border ${
                            r.claimed_at
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {r.claimed_at ? 'Claimed' : 'Unclaimed'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#475569] text-[14px]">{r.claimed_email || '—'}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {r.claimed_at ? (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => setResetTarget(r)}
                            className="gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Reset Claim
                          </Button>
                        ) : (
                          <span className="text-[13px] text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ConfirmationModal
        open={Boolean(resetTarget)}
        onClose={() => !resetting && setResetTarget(null)}
        onConfirm={handleConfirmReset}
        loading={resetting}
        variant="danger"
        title={`Reset Claim for ${resetTarget?.uid || ''}?`}
        description="This deletes the linked registration, volunteer profile, any post-claim login created for it, and allows the volunteer to claim their UID again cleanly."
        confirmLabel="Confirm Reset Claim"
        details={
          resetTarget ? (
            <div className="text-[13px] space-y-1">
              <div>
                <span className="text-[#64748B]">UID:</span>{' '}
                <span className="font-mono font-semibold text-[#991B1B]">{resetTarget.uid}</span>
              </div>
              <div>
                <span className="text-[#64748B]">Volunteer:</span> {resetTarget.name} ({resetTarget.unit_number})
              </div>
              <div>
                <span className="text-[#64748B]">Claimed Email:</span> {resetTarget.claimed_email || '—'}
              </div>
            </div>
          ) : null
        }
      />
    </div>
  );
}
