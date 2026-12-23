import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Megaphone, Send } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import notify from '../../lib/toast';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import EmptyState from '../../components/ui/EmptyState';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernCheckbox from '../../components/ui/ModernCheckbox';
import ModernSelect from '../../components/ui/ModernSelect';
import ModernTextarea from '../../components/ui/ModernTextarea';
import PageHero from '../../components/ui/PageHero';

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
      const msg = `Announcement published! Emails sent: ${res.data.sentCount}, failed: ${res.data.failedCount} (out of ${res.data.recipientCount} recipients).`;
      setNotice(msg);
      if (res.data.failedCount > 0) {
        notify.warning(msg);
      } else {
        notify.success(msg);
      }
      setTitle('');
      setBody('');
      await loadList();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to send announcement.';
      setError(msg);
      notify.error(msg);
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

      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] p-6">
        <h2 className="text-base font-semibold tracking-[-0.02em] text-[#172033] mb-4 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" strokeWidth={1.6} />
          </span>
          Compose Announcement
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className={isAdmin ? 'md:col-span-2' : 'md:col-span-3'}>
              <FloatingInput
                id="ann_title"
                name="title"
                type="text"
                label="Announcement Title"
                placeholder="Orientation session schedule"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            {isAdmin && (
              <ModernSelect
                id="ann_audience"
                name="targetUnit"
                label="Target Audience"
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Units' },
                  ...UNITS.map((u) => ({ value: u, label: u }))
                ]}
              />
            )}
          </div>

          <ModernTextarea
            id="ann_body"
            name="body"
            label="Announcement Message"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            placeholder="Write your announcement message for NSS volunteers..."
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <ModernCheckbox
              id="ann_send_email"
              name="sendEmail"
              variant="switch"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              label={`Also email active volunteers (${recipientInfo.recipientCount} recipients)`}
            />

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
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
      <div className="bg-[#FDFDFC] rounded-[22px] border border-[#E3E7E4] shadow-[0_1px_2px_rgba(19,26,21,0.04),0_8px_24px_-12px_rgba(19,26,21,0.10)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#ECEEEB] font-semibold tracking-[-0.02em] text-[#0F172A] text-base tabular-nums">
          Announcement History ({announcements.length})
        </div>
        <div className="divide-y divide-[#ECEEEB]">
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
                    <span className="px-3 py-0.5 rounded-full bg-[#F1F5F9] text-[#172033] font-mono font-semibold">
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
