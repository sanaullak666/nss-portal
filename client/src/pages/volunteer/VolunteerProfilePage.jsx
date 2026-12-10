import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Save, UserCircle } from 'lucide-react';
import api from '../../api/client';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import PageHero from '../../components/ui/PageHero';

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

  if (loading) return <div className="py-12 text-center text-sm text-[#64748B]">Loading profile...</div>;

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHero
        badges={[
          ...(profile?.unit_number ? [{ label: profile.unit_number }] : []),
          ...(profile?.reg_code ? [{ label: profile.reg_code }] : [])
        ]}
        title="My Volunteer Profile"
        subtitle="Review your verified Pondicherry University academic & NSS record and update contact or team preferences."
        actions={
          <Link
            to="/change-password"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold transition-colors duration-150"
          >
            <KeyRound className="w-4 h-4" strokeWidth={1.5} /> Change Password
          </Link>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>
      <AlertBanner type="success">{notice}</AlertBanner>

      {profile && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-4 flex items-center gap-2">
            <UserCircle className="w-4 h-4 text-[#0F1F5C]" strokeWidth={1.5} /> Official Enrollment Record
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4">
            <div><span className="text-[#64748B]">Full Name:</span> <strong className="font-semibold text-[#0F172A]">{profile.name}</strong></div>
            <div><span className="text-[#64748B]">Registration ID:</span> <span className="font-mono text-xs font-semibold text-[#C81E2B]">{profile.reg_code}</span></div>
            <div><span className="text-[#64748B]">Email:</span> <span className="font-medium text-[#0F172A]">{profile.email}</span></div>
            <div><span className="text-[#64748B]">Univ Reg No:</span> <span className="font-mono text-xs font-semibold text-[#0F172A]">{profile.univ_reg_no}</span></div>
            <div><span className="text-[#64748B]">NSS Unit:</span> <span className="font-mono text-xs font-semibold text-[#0F1F5C]">{profile.unit_number}</span></div>
            <div><span className="text-[#64748B]">Department:</span> <span className="font-medium text-[#0F172A]">{profile.department}</span></div>
            <div><span className="text-[#64748B]">Course &amp; Year:</span> <span className="font-medium text-[#0F172A]">{profile.course} ({profile.year_of_study})</span></div>
            <div><span className="text-[#64748B]">Aadhaar (Masked):</span> <span className="font-mono text-xs font-semibold text-[#0F172A]">{profile.aadhaar_masked}</span></div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-6 space-y-4 text-sm"
      >
        <h2 className="text-base font-semibold text-[#0F172A]">Editable Contact &amp; Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Contact Mobile *</label>
            <input
              value={form.contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
              required
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Alternate Contact</label>
            <input
              value={form.alt_contact_number}
              maxLength={10}
              onChange={(e) => setForm({ ...form, alt_contact_number: e.target.value })}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Present Address *</label>
          <textarea
            rows={2}
            value={form.present_address}
            onChange={(e) => setForm({ ...form, present_address: e.target.value })}
            required
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Permanent Address *</label>
          <textarea
            rows={2}
            value={form.permanent_address}
            onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
            required
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Media Team Interest</label>
            <select
              value={form.interested_in_media}
              onChange={(e) => setForm({ ...form, interested_in_media: e.target.value })}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Leadership Interest</label>
            <select
              value={form.interested_in_leadership}
              onChange={(e) => setForm({ ...form, interested_in_leadership: e.target.value })}
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </div>
        </div>

        {form.interested_in_media === 'Yes' && (
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-2">Preferred Media Roles</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {mediaRoleOptions.map((r) => (
                <label
                  key={r}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    form.media_roles.includes(r)
                      ? 'bg-[#EEF2FF] border-[#0F1F5C] text-[#0F1F5C] font-semibold'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569] hover:bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.media_roles.includes(r)}
                    onChange={() => toggleRole(r)}
                    className="rounded border-slate-300 text-[#0F1F5C]"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">Extra Curricular Skills</label>
          <textarea
            rows={2}
            value={form.extra_curricular_skills}
            onChange={(e) => setForm({ ...form, extra_curricular_skills: e.target.value })}
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F1F5C]/15 focus:border-[#0F1F5C] px-3.5 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150"
        >
          <Save className="w-4 h-4" strokeWidth={1.5} />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
