import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Save, UserCircle } from 'lucide-react';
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

  if (loading) return <div className="py-12 text-center text-slate-500">Loading profile...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F1F5C] flex items-center gap-2">
            <UserCircle className="w-6 h-6" /> My Volunteer Profile
          </h1>
          <p className="text-sm text-slate-600">
            Review your NSS details and update contact or interest preferences.
          </p>
        </div>
        <Link
          to="/change-password"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <KeyRound className="w-4 h-4" /> Change Password
        </Link>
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

      {profile && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><strong>Full Name:</strong> {profile.name}</div>
          <div><strong>Registration ID:</strong> {profile.reg_code}</div>
          <div><strong>Email:</strong> {profile.email}</div>
          <div><strong>Univ Reg No:</strong> {profile.univ_reg_no}</div>
          <div><strong>NSS Unit:</strong> {profile.unit_number}</div>
          <div><strong>Department:</strong> {profile.department}</div>
          <div><strong>Course &amp; Year:</strong> {profile.course} ({profile.year_of_study})</div>
          <div><strong>Aadhaar (Masked):</strong> {profile.aadhaar_masked}</div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4 text-sm"
      >
        <h2 className="font-extrabold text-[#0F1F5C]">Editable Contact &amp; Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">Contact Mobile *</label>
            <input
              value={form.contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Alternate Contact</label>
            <input
              value={form.alt_contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, alt_contact_number: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Present Address *</label>
          <textarea
            rows={2}
            value={form.present_address}
            onChange={(e) => setForm({ ...form, present_address: e.target.value })}
            required
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
          />
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Permanent Address *</label>
          <textarea
            rows={2}
            value={form.permanent_address}
            onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
            required
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold mb-1">Media Team Interest</label>
            <select
              value={form.interested_in_media}
              onChange={(e) => setForm({ ...form, interested_in_media: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 bg-white"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Leadership Interest</label>
            <select
              value={form.interested_in_leadership}
              onChange={(e) => setForm({ ...form, interested_in_leadership: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 bg-white"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
        </div>

        {form.interested_in_media === 'Yes' && (
          <div>
            <label className="block text-xs font-bold mb-1.5">Preferred Media Roles</label>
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
          <label className="block text-xs font-bold mb-1">Extra Curricular Skills</label>
          <textarea
            rows={2}
            value={form.extra_curricular_skills}
            onChange={(e) => setForm({ ...form, extra_curricular_skills: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-sm font-bold cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
