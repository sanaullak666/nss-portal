import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Download, ExternalLink } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

export default function VolunteerCertificatesPage() {
  const [data, setData] = useState({
    totalHours: 0,
    requiredHours: 120,
    completionEligible: false,
    certificates: [],
    eligibleEvents: []
  });
  const [loading, setLoading] = useState(true);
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
    try {
      await api.post(`/certificates/claim/event/${eventId}`);
      setNotice('Event certificate issued! You can now download it.');
      await loadCerts();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate event certificate.');
    }
  };

  const claimCompletionCert = async () => {
    setError('');
    setNotice('');
    try {
      await api.post('/certificates/claim/completion');
      setNotice('NSS Completion Certificate issued!');
      await loadCerts();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate completion certificate.');
    }
  };

  const progressPct = Math.min(100, Math.round((data.totalHours / (data.requiredHours || 120)) * 100));

  return (
    <div className="space-y-6">
      <div className="border-b border-[#E2E8F0] pb-5">
        <h1 className="text-2xl font-bold text-[#0F172A]">My NSS Certificates</h1>
        <p className="text-sm text-[#475569] mt-1">
          Download verified event participation certificates and your NSS completion certificate
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3.5 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" strokeWidth={1.5} />
          <span>{notice}</span>
        </div>
      )}

      {/* Completion Progress */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#64748B]">Completion Progress</div>
            <div className="text-xl font-bold tabular-nums text-[#0F1F5C] mt-0.5">
              {data.totalHours} / {data.requiredHours} Hours{' '}
              <span className="text-sm font-mono text-[#64748B]">({progressPct}%)</span>
            </div>
          </div>
          {data.completionEligible && (
            <button
              type="button"
              onClick={claimCompletionCert}
              className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors duration-150"
            >
              Generate Completion Certificate
            </button>
          )}
        </div>
        <div className="w-full h-3 rounded-full bg-[#E2E8F0] overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              progressPct >= 100 ? 'bg-[#16A34A]' : 'bg-[#0F1F5C]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Claimable Event Certificates */}
      {data.eligibleEvents?.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111827]">
            Ready to Generate (Verified Event Attendance)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.eligibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-[#F5F7FA] rounded-xl border border-[#111827]/10 p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-medium text-[#111827] text-sm">{ev.title}</div>
                  <div className="text-xs text-[#6B7487] tabular-nums">
                    {String(ev.event_date).slice(0, 10)} &middot; {ev.hours_credit} hrs
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => claimEventCert(ev.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-medium cursor-pointer shrink-0 transition-colors duration-150"
                >
                  Generate
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Issued Certificates */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] font-semibold text-[#0F172A] text-base tabular-nums">
          Issued Certificates ({data.certificates?.length || 0})
        </div>
        <div className="divide-y divide-[#111827]/8">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#6B7487]">Loading certificates</div>
          ) : data.certificates?.length === 0 ? (
            <div className="p-8 text-center text-[#6B7487] text-sm">
              No certificates issued yet. Attend verified events to earn certificates.
            </div>
          ) : (
            data.certificates.map((cert) => (
              <div
                key={cert.id}
                className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#ECEFF4] text-[#0F1F5C] text-xs font-medium capitalize">
                      {cert.type}
                    </span>
                    <span className="font-medium text-[#111827] text-sm">
                      {cert.type === 'completion'
                        ? 'NSS Completion Certificate'
                        : cert.event_title}
                    </span>
                  </div>
                  <div className="text-xs text-[#6B7487] mt-1 tabular-nums">
                    Code: <code className="font-mono font-medium text-[#111827]">{cert.verification_code}</code>{' '}
                    &middot; Issued: {String(cert.issued_on).slice(0, 10)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/verify/${cert.verification_code}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#111827]/15 text-xs font-medium text-[#4B5565] hover:bg-[#ECEFF4] transition-colors duration-150"
                  >
                    Verify <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                  <a
                    href={`/api/certificates/${cert.id}/download`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-medium transition-colors duration-150"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} /> Download PDF
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
