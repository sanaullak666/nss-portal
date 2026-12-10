import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Send } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';
import EmptyState from '../../components/ui/EmptyState';

const UNITS = ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6'];

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [announcements, setAnnouncements] = useState([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetUnit, setTargetUnit] = useState(isAdmin ? 'ALL' : user?.unit_number || '');
  const [sendEmail, setSendEmail] = useState(true);
  const [recipientInfo, setRecipientInfo] = useState({
    recipientCount: 0,
    exceedsDailyWarning: false
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadList = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await api.get('/announcements', { background: silent });
      setAnnouncements(res.data?.announcements || []);
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error || 'Failed to load announcements.');
      }
    }
  }, []);

  const loadRecipientCount = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const res = await api.get('/announcements/recipients-count', {
          params: { unit: isAdmin ? targetUnit : user?.unit_number },
          background: silent
        });
        setRecipientInfo({
          recipientCount: res.data?.recipientCount || 0,
          exceedsDailyWarning: Boolean(res.data?.exceedsDailyWarning)
        });
      } catch (e) {}
    },
    [isAdmin, targetUnit, user?.unit_number]
  );

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    loadRecipientCount();
  }, [loadRecipientCount]);

  useAutoRefresh(
    () => {
      loadList({ silent: true });
      return loadRecipientCount({ silent: true });
    },
    { enabled: !sending }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSending(true);
    try {
      const res = await api.post('/announcements', {
        title,
        body,
        unit_number: isAdmin ? targetUnit : user?.unit_number,
        sendEmail
      });
      setNotice(
        `Announcement published! Emails sent: ${res.data.sentCount}, failed: ${res.data.failedCount} (out of ${res.data.recipientCount} recipients).`
      );
      setTitle('');
      setBody('');
      await loadList();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send announcement.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: isAdmin ? 'Audience: All Units or Targeted' : `Unit Scope: ${user?.unit_number}` },
          { label: `${recipientInfo.recipientCount} Email Recipients` },
          { label: `${announcements.length} Broadcasts Sent` }
        ]}
        title="Announcements & Broadcasts"
        subtitle={
          isAdmin
            ? 'Send dashboard notices and batch email broadcasts to all active NSS volunteers or a specific unit.'
            : `Send dashboard notices and email broadcasts to active volunteers in ${user?.unit_number}.`
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
        <h2 className="text-base font-semibold text-[#0F172A] mb-4 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} /> Compose Announcement
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Orientation session schedule"
                className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
              />
            </div>

            {isAdmin && (
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Audience</label>
                <select
                  value={targetUnit}
                  onChange={(e) => setTargetUnit(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
                >
                  <option value="ALL">All Units</option>
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Message *</label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              placeholder="Write announcement"
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#475569] cursor-pointer tabular-nums">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
              />
              Also email active volunteers ({recipientInfo.recipientCount} recipients)
            </label>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-medium cursor-pointer transition-colors duration-150"
            >
              <Send className="w-4 h-4" strokeWidth={1.5} />
              {sending ? 'Sending...' : 'Publish Announcement'}
            </button>
          </div>

          {sendEmail && recipientInfo.exceedsDailyWarning && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" strokeWidth={1.5} />
              <div>
                <strong className="font-semibold">Gmail Daily Limit Warning:</strong> Sending to{' '}
                <strong className="font-semibold tabular-nums">{recipientInfo.recipientCount}</strong>{' '}
                recipients exceeds the safe ~400/day threshold for standard Gmail SMTP (~500/day
                limit). Consider targeting individual units or unchecking email delivery to post to
                volunteer dashboards only.
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Sent History */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base tabular-nums">
          Announcement History ({announcements.length})
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No Announcements Sent Yet"
              description="Broadcast your first update to active volunteers using the composer above."
            />
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="p-5 sm:px-6 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#0F172A]">{a.title}</div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono font-medium">
                      {a.unit_number || 'All Units'}
                    </span>
                    <span className="text-emerald-700 font-semibold">Sent: {a.sent_count}</span>
                    {a.failed_count > 0 && (
                      <span className="text-[#C81E2B] font-semibold">Failed: {a.failed_count}</span>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#475569] whitespace-pre-line">{a.body}</p>
                <div className="text-xs text-[#64748B] tabular-nums">
                  By {a.author_name || 'Coordinator'} &middot;{' '}
                  {new Date(a.created_at).toLocaleString('en-IN')}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
