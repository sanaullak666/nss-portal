import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Users, X } from 'lucide-react';
import ModernCheckbox from '../ui/ModernCheckbox';
import { Button } from '@/components/ui/button';

export default function SignupsModal({
  open = false,
  title = 'Signups',
  signups = [],
  onApprove,
  onReject,
  onBulkApprove,
  onBulkReject,
  onClose
}) {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    setSelectedIds([]);
  }, [open, signups]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const allSelected = signups.length > 0 && selectedIds.length === signups.length;
  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : signups.map((s) => s.id));
  };
  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full sm:max-w-3xl max-h-[90dvh] bg-white/95 backdrop-blur-md rounded-t-3xl sm:rounded-2xl border border-[#E2E8F0] shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[20px] font-semibold text-[#0F172A] truncate">{title}</h2>
              <p className="text-[13px] font-medium text-[#64748B] tabular-nums">
                {signups.length} volunteer signup{signups.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close signups modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 flex-1">
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-violet-50/80 p-2.5 rounded-xl border border-violet-200">
              <span className="text-[13px] font-medium text-violet-900">
                {selectedIds.length} selected:
              </span>
              {onBulkApprove && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onBulkApprove(selectedIds)}
                  className="gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Bulk Approve
                </Button>
              )}
              {onBulkReject && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onBulkReject(selectedIds)}
                  className="gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Bulk Reject
                </Button>
              )}
            </div>
          )}

          {/* Mobile Cards (<768px) */}
          <div className="md:hidden space-y-2.5">
            {signups.length === 0 ? (
              <div className="py-10 text-center text-slate-500 text-sm">No signups yet.</div>
            ) : (
              <>
                <div className="flex items-center justify-between px-1 pb-1">
                  <ModernCheckbox
                    ariaLabel="Select all signups mobile"
                    label="Select all"
                    checked={allSelected}
                    onChange={toggleAll}
                  />
                </div>
                {signups.map((s) => (
                  <div
                    key={`mob-${s.id}`}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <ModernCheckbox
                          ariaLabel={`Select ${s.name}`}
                          checked={selectedIds.includes(s.id)}
                          onChange={() => toggleOne(s.id)}
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 text-[15px] truncate">
                            {s.name}
                          </div>
                          <div className="text-[13px] font-medium text-slate-500 truncate">
                            <span className="font-mono">{s.code}</span> &bull; {s.email}
                          </div>
                          <div className="text-[13px] font-medium text-[#64748B] mt-0.5">
                            <span className="text-violet-700">{s.unit}</span> &bull;{' '}
                            {s.department}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium capitalize shrink-0 ${
                          s.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : s.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      {s.status !== 'approved' && (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => onApprove?.(s.id)}
                          className="flex-1"
                        >
                          Approve
                        </Button>
                      )}
                      {s.status !== 'rejected' && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => onReject?.(s.id)}
                          className="flex-1"
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>

          {/* Desktop Table (>=768px) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E8F0]">
            <table className="w-full text-left text-[15px] border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[13px] font-medium text-[#64748B]">
                  <th className="py-2.5 px-3">
                    <ModernCheckbox
                      ariaLabel="Select all signups"
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="py-2.5 px-3">Volunteer</th>
                  <th className="py-2.5 px-3">Unit / Dept</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {signups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No signups yet.
                    </td>
                  </tr>
                ) : (
                  signups.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3">
                        <ModernCheckbox
                          ariaLabel={`Select ${s.name}`}
                          checked={selectedIds.includes(s.id)}
                          onChange={() => toggleOne(s.id)}
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{s.name}</div>
                        <div className="text-[13px] font-medium text-slate-500">
                          <span className="font-mono">{s.code}</span> &bull; {s.email}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[13px] font-medium">
                        <span className="text-violet-700">{s.unit}</span> &bull;{' '}
                        {s.department}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[13px] font-medium capitalize ${
                            s.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : s.status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                        {s.status !== 'approved' && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => onApprove?.(s.id)}
                          >
                            Approve
                          </Button>
                        )}
                        {s.status !== 'rejected' && (
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => onReject?.(s.id)}
                          >
                            Reject
                          </Button>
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
    </div>,
    document.body
  );
}
