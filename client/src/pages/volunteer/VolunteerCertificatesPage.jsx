import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Award, CheckCircle2, Download, ExternalLink } from 'lucide-react';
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
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
          <Award className="w-6 h-6" /> My NSS Certificates
        </h1>
        <p className="text-sm text-slate-600">
          Download verified event participation certificates and your NSS completion certificate.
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

      {/* Completion Progress */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase text-slate-500">Completion Progress</div>
            <div className="text-xl font-black text-[#0F1F5C]">
              {data.totalHours} / {data.requiredHours} Hours ({progressPct}%)
            </div>
          </div>
          {data.completionEligible && (
            <button
              type="button"
              onClick={claimCompletionCert}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Generate Completion Certificate
            </button>
          )}
        </div>
        <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0F1F5C] to-emerald-500 transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Claimable Event Certificates */}
      {data.eligibleEvents?.length > 0 && (
        <div className="bg-amber-50 rounded-2xl border border-amber-200 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-amber-900">
            Ready to Generate (Verified Event Attendance)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.eligibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="bg-white rounded-xl border border-amber-200 p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-slate-900 text-sm">{ev.title}</div>
                  <div className="text-xs text-slate-500">
                    {String(ev.event_date).slice(0, 10)} &bull; {ev.hours_credit} hrs
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => claimEventCert(ev.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1F5C] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  Generate
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Issued Certificates */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 font-extrabold text-[#0F1F5C]">
          Issued Certificates ({data.certificates?.length || 0})
        </div>
        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-8 text-center text-slate-500">Loading certificates...</div>
          ) : data.certificates?.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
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
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0F1F5C] text-xs font-bold uppercase">
                      {cert.type}
                    </span>
                    <span className="font-bold text-slate-900 text-sm">
                      {cert.type === 'completion'
                        ? 'NSS Completion Certificate'
                        : cert.event_title}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Code: <code className="font-mono font-bold">{cert.verification_code}</code> &bull;
                    Issued: {String(cert.issued_on).slice(0, 10)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    to={`/verify/${cert.verification_code}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Verify <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                  <a
                    href={`/api/certificates/${cert.id}/download`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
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
