import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Save } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';

export default function VolunteerProfilePage() {
  const [profile, setProfile] = useState(null);
  const [mediaRoleOptions, setMediaRoleOptions] = useState([]);
  const [form, setForm] = useState({
    contact_number: '',
    alt_contact_number: '',
    present_address: '',
    permanent_address: '',
    extra_curricular_skills: '',
    interested_in_media: 'No',
    media_roles: [],
    interested_in_leadership: 'No'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProfile = useCallback((syncForm = false, { silent = false } = {}) => {
    return api
      .get('/volunteer/profile', { background: silent })
      .then((res) => {
        const p = res.data?.profile;
        setProfile(p);
        setMediaRoleOptions(res.data?.mediaRoleOptions || []);
        if (p && syncForm) {
          setForm({
            contact_number: p.contact_number || '',
            alt_contact_number: p.alt_contact_number || '',
            present_address: p.present_address || '',
            permanent_address: p.permanent_address || '',
            extra_curricular_skills: p.extra_curricular_skills || '',
            interested_in_media: p.interested_in_media || 'No',
            media_roles: p.media_roles || [],
            interested_in_leadership: p.interested_in_leadership || 'No'
          });
        }
      })
      .catch((err) => {
        if (!silent) {
          setError(err.response?.data?.error || 'Failed to load profile.');
        }
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadProfile(true);
  }, [loadProfile]);

  useAutoRefresh(() => loadProfile(false, { silent: true }), { enabled: !saving });

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const res = await api.put('/volunteer/profile', form);
      setProfile(res.data?.profile);
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRole = (role) => {
    setForm((prev) => ({
      ...prev,
      media_roles: prev.media_roles.includes(role)
        ? prev.media_roles.filter((r) => r !== role)
        : [...prev.media_roles, role]
    }));
  };

  if (loading) return <div className="py-12 text-center text-sm text-[#6B7487]">Loading profile</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#111827]/10 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-[#111827]">My Volunteer Profile</h1>
          <p className="text-sm text-[#4B5565] mt-1">
            Review your NSS details and update contact or interest preferences
          </p>
        </div>
        <Link
          to="/change-password"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#111827]/15 bg-white text-xs font-medium text-[#4B5565] hover:bg-[#ECEFF4] transition-colors duration-150"
        >
          <KeyRound className="w-4 h-4" strokeWidth={1.5} /> Change Password
        </Link>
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

      {profile && (
        <div className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] p-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><span className="text-[#6B7487]">Full Name:</span> <strong className="font-medium text-[#111827]">{profile.name}</strong></div>
          <div><span className="text-[#6B7487]">Registration ID:</span> <span className="font-mono text-xs font-medium text-[#B91C1C]">{profile.reg_code}</span></div>
          <div><span className="text-[#6B7487]">Email:</span> <span className="font-medium text-[#111827]">{profile.email}</span></div>
          <div><span className="text-[#6B7487]">Univ Reg No:</span> <span className="font-mono text-xs font-medium text-[#111827]">{profile.univ_reg_no}</span></div>
          <div><span className="text-[#6B7487]">NSS Unit:</span> <span className="font-mono text-xs font-medium text-[#0F1F5C]">{profile.unit_number}</span></div>
          <div><span className="text-[#6B7487]">Department:</span> <span className="font-medium text-[#111827]">{profile.department}</span></div>
          <div><span className="text-[#6B7487]">Course &amp; Year:</span> <span className="font-medium text-[#111827]">{profile.course} ({profile.year_of_study})</span></div>
          <div><span className="text-[#6B7487]">Aadhaar (Masked):</span> <span className="font-mono text-xs font-medium text-[#111827]">{profile.aadhaar_masked}</span></div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-[#111827]/10 shadow-[0_1px_2px_rgba(17,24,39,0.05)] p-6 space-y-4 text-sm"
      >
        <h2 className="text-base font-semibold text-[#111827]">Editable Contact &amp; Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1">Contact Mobile *</label>
            <input
              value={form.contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
              required
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1">Alternate Contact</label>
            <input
              value={form.alt_contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, alt_contact_number: e.target.value })}
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4B5565] mb-1">Present Address *</label>
          <textarea
            rows={2}
            value={form.present_address}
            onChange={(e) => setForm({ ...form, present_address: e.target.value })}
            required
            className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4B5565] mb-1">Permanent Address *</label>
          <textarea
            rows={2}
            value={form.permanent_address}
            onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
            required
            className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1">Media Team Interest</label>
            <select
              value={form.interested_in_media}
              onChange={(e) => setForm({ ...form, interested_in_media: e.target.value })}
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2 bg-white"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1">Leadership Interest</label>
            <select
              value={form.interested_in_leadership}
              onChange={(e) => setForm({ ...form, interested_in_leadership: e.target.value })}
              className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2 bg-white"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
        </div>

        {form.interested_in_media === 'Yes' && (
          <div>
            <label className="block text-xs font-medium text-[#4B5565] mb-1.5">Preferred Media Roles</label>
            <div className="grid grid-cols-2 gap-2">
              {mediaRoleOptions.map((r) => (
                <label key={r} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.media_roles.includes(r)}
                    onChange={() => toggleRole(r)}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4B5565] mb-1">Extra Curricular Skills</label>
          <textarea
            rows={2}
            value={form.extra_curricular_skills}
            onChange={(e) => setForm({ ...form, extra_curricular_skills: e.target.value })}
            className="w-full rounded-lg border border-[#111827]/15 px-3.5 py-2"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-medium cursor-pointer transition-colors duration-150"
        >
          <Save className="w-4 h-4" strokeWidth={1.5} />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
