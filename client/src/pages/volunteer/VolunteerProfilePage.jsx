import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, KeyRound, Loader2, Save, UserCircle } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import FieldLabel from '../../components/ui/FieldLabel';
import FloatingInput from '../../components/ui/FloatingInput';
import ModernTextarea from '../../components/ui/ModernTextarea';
import PageHero from '../../components/ui/PageHero';
import ProfileSkeleton from '../../components/ui/ProfileSkeleton';

export default function VolunteerProfilePage() {
  const toast = useToast();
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
      toast.success('Profile updated successfully.', 'Changes Saved');
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update profile.';
      setError(msg);
      toast.error(msg, 'Update Failed');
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

  if (loading) return <ProfileSkeleton />;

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
          <FloatingInput
            id="vol_contact"
            name="contact_number"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            label="Contact Mobile"
            value={form.contact_number}
            onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
            inputClassName="font-mono tabular-nums"
            required
          />
          <FloatingInput
            id="vol_alt_contact"
            name="alt_contact_number"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            label="Alternate Contact"
            hint="Optional"
            value={form.alt_contact_number}
            onChange={(e) => setForm({ ...form, alt_contact_number: e.target.value })}
            inputClassName="font-mono tabular-nums"
          />
        </div>

        <ModernTextarea
          id="vol_present_addr"
          name="present_address"
          label="Present Address"
          rows={2}
          value={form.present_address}
          onChange={(e) => setForm({ ...form, present_address: e.target.value })}
          required
        />

        <ModernTextarea
          id="vol_perm_addr"
          name="permanent_address"
          label="Permanent Address"
          rows={2}
          value={form.permanent_address}
          onChange={(e) => setForm({ ...form, permanent_address: e.target.value })}
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="interested_in_media">Media Team Interest</FieldLabel>
            <ChoiceGroup
              id="interested_in_media"
              name="interested_in_media"
              variant="segmented"
              value={form.interested_in_media}
              onChange={(e) => setForm({ ...form, interested_in_media: e.target.value })}
              layout="grid-2"
              options={['No', 'Yes']}
            />
          </div>
          <div>
            <FieldLabel htmlFor="interested_in_leadership">Leadership Interest</FieldLabel>
            <ChoiceGroup
              id="interested_in_leadership"
              name="interested_in_leadership"
              variant="segmented"
              value={form.interested_in_leadership}
              onChange={(e) => setForm({ ...form, interested_in_leadership: e.target.value })}
              layout="grid-2"
              options={['No', 'Yes']}
            />
          </div>
        </div>

        {form.interested_in_media === 'Yes' && (
          <div>
            <FieldLabel hint={`${form.media_roles.length} selected`}>Preferred Media Roles</FieldLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {mediaRoleOptions.map((r) => {
                const checked = form.media_roles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => toggleRole(r)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors text-left ${
                      checked
                        ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B] font-semibold'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 ${
                        checked ? 'bg-[#991B1B] border-[#991B1B] text-white' : 'bg-white border-[#CBD5E1]'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                    <span>{r}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <ModernTextarea
          id="vol_skills"
          name="extra_curricular_skills"
          label="Extra Curricular Skills"
          hint="Optional"
          rows={2}
          value={form.extra_curricular_skills}
          onChange={(e) => setForm({ ...form, extra_curricular_skills: e.target.value })}
        />

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-xs"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" strokeWidth={1.6} />
          )}
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
