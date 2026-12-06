import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Award, CheckCircle2, Download, Mail, Settings } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';

export default function CertificatesManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [data, setData] = useState({
    requiredHours: 120,
    completionEligibleCount: 0,
    events: [],
    certificates: []
  });
  const [selectedEventId, setSelectedEventId] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [reqHoursInput, setReqHoursInput] = useState('120');
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get('/certificates/manage', { background: silent });
        setData(res.data);
        if (!silent) {
          setReqHoursInput(String(res.data?.requiredHours || 120));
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

  const handleSaveRequiredHours = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await api.patch('/portal-settings/required-hours', {
        requiredHours: Number(reqHoursInput)
      });
      setNotice(`Required NSS completion hours updated to ${res.data.requiredHours}.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update required hours.');
    }
  };

  const handleBulkIssueEvent = async () => {
    if (!selectedEventId) return;
    setError('');
    setNotice('');
    setIssuing(true);
    try {
      const res = await api.post(`/certificates/issue/event/${selectedEventId}`, { sendEmail });
      setNotice(
        `Issued ${res.data.issuedCount} event certificate(s). Emailed: ${res.data.emailedCount}, Failed: ${res.data.emailFailures}.`
      );
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to issue event certificates.');
    } finally {
      setIssuing(false);
    }
  };

  const handleBulkIssueCompletion = async () => {
    setError('');
    setNotice('');
    setIssuing(true);
    try {
      const res = await api.post('/certificates/issue/completion', { sendEmail });
      setNotice(
        `Issued ${res.data.issuedCount} completion certificate(s). Emailed: ${res.data.emailedCount}, Failed: ${res.data.emailFailures}.`
      );
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to issue completion certificates.');
    } finally {
      setIssuing(false);
    }
  };

  const handleEmailSingle = async (certId) => {
    setError('');
    setNotice('');
    try {
      await api.post(`/certificates/${certId}/email`);
      setNotice('Certificate PDF emailed to volunteer.');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to email certificate.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
          <Award className="w-6 h-6" /> Certificates Issuance &amp; Verification
        </h1>
        <p className="text-sm text-slate-600">
          Bulk issue event and completion certificates and email PDFs to volunteers.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border-l-4 border-red-600 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 border-l-4 border-emerald-600 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bulk Event Certificates */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F1F5C]">
            Bulk Issue Event Certificates
          </h2>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
          >
            {data.events.length === 0 ? (
              <option value="">No events available</option>
            ) : (
              data.events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.event_date})
                </option>
              ))
            )}
          </select>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
            />
            Email PDF certificates to volunteers in batches
          </label>
          <button
            type="button"
            disabled={issuing || !selectedEventId}
            onClick={handleBulkIssueEvent}
            className="w-full py-2.5 px-4 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            {issuing ? 'Processing...' : 'Issue Event Certificates (Verified Attendees)'}
          </button>
        </div>

        {/* Completion Certificates + Admin Hours Setting */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F1F5C]">
            Completion Certificates ({data.completionEligibleCount} Eligible)
          </h2>
          <p className="text-xs text-slate-600">
            Volunteers reaching <strong>{data.requiredHours} verified hours</strong> qualify for the
            official completion certificate.
          </p>
          <button
            type="button"
            disabled={issuing}
            onClick={handleBulkIssueCompletion}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
          >
            {issuing ? 'Processing...' : 'Issue Eligible Completion Certificates'}
          </button>

          {isAdmin && (
            <form
              onSubmit={handleSaveRequiredHours}
              className="pt-4 border-t border-slate-100 flex items-center gap-2"
            >
              <Settings className="w-4 h-4 text-slate-500 shrink-0" />
              <label className="text-xs font-bold text-slate-700 shrink-0">Required Hours:</label>
              <input
                type="number"
                min="1"
                max="1000"
                value={reqHoursInput}
                onChange={(e) => setReqHoursInput(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Save
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Issued Certificates Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C]">
          Issued Certificates ({data.certificates.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Volunteer</th>
                <th className="py-3 px-4">Type / Event</th>
                <th className="py-3 px-4">Issued On</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              ) : data.certificates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No certificates issued yet.
                  </td>
                </tr>
              ) : (
                data.certificates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-mono text-xs font-bold text-[#0F1F5C]">
                      {c.verification_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{c.volunteer_name}</div>
                      <div className="text-xs text-slate-500">
                        {c.unit_number} &bull; {c.reg_code}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="uppercase font-bold text-emerald-700">{c.type}</span>
                      {c.event_title ? ` — ${c.event_title}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {String(c.issued_on).slice(0, 10)}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <a
                        href={`/api/certificates/${c.id}/download`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-700 text-white text-xs font-bold"
                      >
                        <Download className="w-3.5 h-3.5" /> PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => handleEmailSingle(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" /> Email
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
