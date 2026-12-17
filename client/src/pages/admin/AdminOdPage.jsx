import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  FileCheck2,
  History,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  XCircle
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import useAutoRefresh from '../../hooks/useAutoRefresh';
import AlertBanner from '../../components/ui/AlertBanner';
import ChoiceGroup from '../../components/ui/ChoiceGroup';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import FieldLabel from '../../components/ui/FieldLabel';
import FloatingInput from '../../components/ui/FloatingInput';
import LoadingIndicator from '../../components/ui/LoadingIndicator';
import ModernCheckbox from '../../components/ui/ModernCheckbox';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';
import ModernTextarea from '../../components/ui/ModernTextarea';
import NoSearchResults from '../../components/ui/NoSearchResults';
import PageHero from '../../components/ui/PageHero';
import StatCard from '../../components/ui/StatCard';
import TableSkeleton from '../../components/ui/TableSkeleton';

const WINDOW_STATUS_STYLES = {
  draft: 'bg-slate-100 text-[#475569] border-[#E2E8F0]',
  scheduled: 'bg-blue-50 text-[#2563EB] border-blue-200',
  open: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  closed: 'bg-slate-100 text-[#64748B] border-[#E2E8F0]',
  manually_closed: 'bg-red-50 text-[#DC2626] border-red-200'
};

const APP_STATUS_STYLES = {
  pending: 'bg-amber-50 text-[#D97706] border-amber-200',
  approved: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  rejected: 'bg-red-50 text-[#DC2626] border-red-200'
};

function getTodayIstYmd() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

export default function AdminOdPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'applications' ? 'applications' : 'windows';
  const [activeTab, setActiveTab] = useState(initialTab);

  const [windows, setWindows] = useState([]);
  const [summary, setSummary] = useState({
    totalWindows: 0,
    openWindows: 0,
    scheduledWindows: 0,
    totalApplications: 0,
    pendingApplications: 0,
    approvedApplications: 0,
    rejectedApplications: 0
  });
  const [loadingWindows, setLoadingWindows] = useState(true);

  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [appFilters, setAppFilters] = useState({ eventId: '', status: '', search: '' });

  const [selectableEvents, setSelectableEvents] = useState([]);
  const [windowModal, setWindowModal] = useState(null); // null | { mode: 'create' } | { mode: 'edit', window }
  const [selectedEventId, setSelectedEventId] = useState('');
  const [eventEligibility, setEventEligibility] = useState(null);
  const [loadingEligibility, setLoadingEligibility] = useState(false);

  const [winForm, setWinForm] = useState({
    open_date: getTodayIstYmd(),
    open_time: '09:00',
    close_date: getTodayIstYmd(),
    close_time: '17:00',
    instructions: '',
    action: 'publish'
  });
  const [savingWindow, setSavingWindow] = useState(false);

  const [statusConfirm, setStatusConfirm] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);

  const [decisionModal, setDecisionModal] = useState(null); // null | { apps, decision }
  const [decisionRemarks, setDecisionRemarks] = useState('');
  const [decidingBusy, setDecidingBusy] = useState(false);
  const [selectedAppIds, setSelectedAppIds] = useState([]);

  // Admin Create & Edit OD Application modals (CRUD)
  const [createAppModal, setCreateAppModal] = useState(false);
  const [createAppForm, setCreateAppForm] = useState({
    od_window_id: '',
    volunteer_id: '',
    reason: '',
    status: 'approved',
    admin_remarks: ''
  });
  const [createAppVolunteers, setCreateAppVolunteers] = useState([]);
  const [loadingCreateAppVols, setLoadingCreateAppVols] = useState(false);
  const [savingCreateApp, setSavingCreateApp] = useState(false);

  const [editAppModal, setEditAppModal] = useState(null); // null | app
  const [editAppForm, setEditAppForm] = useState({ status: 'pending', reason: '', admin_remarks: '' });
  const [savingEditApp, setSavingEditApp] = useState(false);

  const [error, setError] = useState('');

  const loadWindows = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingWindows(true);
    try {
      const res = await api.get('/od/admin/windows', { background: silent });
      setWindows(res.data?.windows || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      if (!silent) {
        const msg = err.response?.data?.error || 'Failed to load OD windows.';
        setError(msg);
      }
    } finally {
      if (!silent) setLoadingWindows(false);
    }
  }, []);

  const loadSelectableEvents = useCallback(async ({ silent = false } = {}) => {
    try {
      const res = await api.get('/od/admin/events', { background: silent });
      setSelectableEvents(res.data?.events || []);
    } catch (err) {
      if (!silent) setError(err.response?.data?.error || 'Failed to load existing events.');
    }
  }, []);

  const loadApplications = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingApps(true);
      try {
        const res = await api.get('/od/admin/applications', {
          params: {
            eventId: appFilters.eventId || undefined,
            status: appFilters.status || undefined,
            search: appFilters.search || undefined
          },
          background: silent
        });
        setApplications(res.data?.applications || []);
      } catch (err) {
        if (!silent) {
          const msg = err.response?.data?.error || 'Failed to load OD applications.';
          setError(msg);
        }
      } finally {
        if (!silent) setLoadingApps(false);
      }
    },
    [appFilters]
  );

  useEffect(() => {
    loadWindows();
    loadSelectableEvents();
  }, [loadWindows, loadSelectableEvents]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const fetchEligibilityForEvent = useCallback(async (evId) => {
    if (!evId) {
      setEventEligibility(null);
      return;
    }
    setLoadingEligibility(true);
    try {
      const res = await api.get(`/od/admin/events/${evId}/eligibility`);
      setEventEligibility(res.data || null);
    } catch (err) {
      setEventEligibility(null);
      toast.error(err.response?.data?.error || 'Failed to load event attendance eligibility.');
    } finally {
      setLoadingEligibility(false);
    }
  }, [toast]);

  const openCreateModal = useCallback(() => {
    setError('');
    setSelectedEventId('');
    setEventEligibility(null);
    const today = getTodayIstYmd();
    setWinForm({
      open_date: today,
      open_time: '09:00',
      close_date: today,
      close_time: '17:00',
      instructions: '',
      action: 'publish'
    });
    loadSelectableEvents({ silent: true });
    setWindowModal({ mode: 'create' });
  }, [loadSelectableEvents]);

  const openEditModal = (win) => {
    setError('');
    setSelectedEventId(String(win.event_id));
    fetchEligibilityForEvent(win.event_id);
    setWinForm({
      open_date: win.open_date,
      open_time: win.open_time,
      close_date: win.close_date,
      close_time: win.close_time,
      instructions: win.instructions || '',
      action: win.stored_status === 'draft' ? 'draft' : 'publish'
    });
    setWindowModal({ mode: 'edit', window: win });
  };

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openCreateModal();
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, openCreateModal]);

  useAutoRefresh(
    () => Promise.all([loadWindows({ silent: true }), loadApplications({ silent: true })]),
    {
      enabled:
        !windowModal && !statusConfirm && !decisionModal && !createAppModal && !editAppModal
    }
  );

  const handleSelectExistingEvent = (e) => {
    const val = e.target.value;
    setSelectedEventId(val);
    fetchEligibilityForEvent(val);
  };

  const handleSaveWindow = async (e) => {
    e.preventDefault();
    if (windowModal?.mode === 'create' && !selectedEventId) {
      toast.warning('Select an existing event from the dropdown first.', 'Event Required');
      return;
    }

    setSavingWindow(true);
    setError('');
    try {
      if (windowModal.mode === 'create') {
        await api.post('/od/admin/windows', {
          event_id: Number(selectedEventId),
          ...winForm
        });
        toast.success('OD application window configured for existing event.', 'OD Window Saved');
      } else {
        await api.put(`/od/admin/windows/${windowModal.window.id}`, winForm);
        toast.success('OD application window updated.', 'OD Window Updated');
      }
      setWindowModal(null);
      await Promise.all([loadWindows(), loadSelectableEvents({ silent: true })]);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to save OD window.';
      setError(msg);
      toast.error(msg, 'Save Failed');
    } finally {
      setSavingWindow(false);
    }
  };

  const executeStatusUpdate = async (win, targetAction) => {
    setStatusBusy(true);
    try {
      const res = await api.patch(`/od/admin/windows/${win.id}/status`, { status: targetAction });
      toast.success(
        `OD window for "${win.event_title}" is now ${res.data?.window?.status_label || targetAction}.`,
        'Window Status Updated'
      );
      setStatusConfirm(null);
      await Promise.all([loadWindows(), loadSelectableEvents({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update OD window status.');
    } finally {
      setStatusBusy(false);
    }
  };

  const requestStatusChange = (win, targetAction) => {
    const isManualClose = targetAction === 'manually_closed';
    setStatusConfirm({
      variant: isManualClose ? 'warning' : 'primary',
      title: isManualClose
        ? 'Manually Close OD Window?'
        : targetAction === 'publish' || targetAction === 'reopen'
        ? 'Publish / Reopen OD Application Window?'
        : 'Move OD Window to Draft?',
      description: isManualClose
        ? 'Volunteers will immediately stop seeing the Apply option for this event. Existing applications remain preserved for admin review.'
        : 'Server timestamps (Asia/Kolkata) will determine whether the window becomes Scheduled, Open, or Closed.',
      confirmLabel: isManualClose ? 'Close OD Window' : 'Confirm',
      details: (
        <div>
          <strong className="text-[#172033]">{win.event_title}</strong> ({win.event_date})
        </div>
      ),
      action: () => executeStatusUpdate(win, targetAction)
    });
  };

  const executeDeleteWindow = async (win) => {
    setStatusBusy(true);
    try {
      const res = await api.delete(`/od/admin/windows/${win.id}`);
      toast.success(res.data?.message || 'OD window deleted.', 'Window Deleted');
      setStatusConfirm(null);
      await Promise.all([loadWindows(), loadApplications(), loadSelectableEvents({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete OD window.');
    } finally {
      setStatusBusy(false);
    }
  };

  const requestDeleteWindow = (win) => {
    setStatusConfirm({
      variant: 'danger',
      title: 'Delete OD Application Window?',
      description:
        win.total_applications > 0
          ? `Deleting this window will also permanently remove ${win.total_applications} linked OD application(s). Event and attendance records are untouched.`
          : 'This permanently deletes the OD application window configuration. Existing event and attendance records remain intact.',
      confirmLabel: 'Delete Window',
      details: (
        <div>
          <strong className="text-[#172033]">{win.event_title}</strong> ({win.event_date})
        </div>
      ),
      action: () => executeDeleteWindow(win)
    });
  };

  const loadEligibleVolunteersForWindow = async (windowId) => {
    const win = windows.find((w) => String(w.id) === String(windowId));
    if (!win) {
      setCreateAppVolunteers([]);
      return;
    }
    setLoadingCreateAppVols(true);
    try {
      const [eligRes, existingAppsRes] = await Promise.all([
        api.get(`/od/admin/events/${win.event_id}/eligibility`),
        api.get('/od/admin/applications', { params: { eventId: win.event_id } })
      ]);
      const appliedVolIds = new Set(
        (existingAppsRes.data?.applications || []).map((a) => a.volunteer_id)
      );
      const presentNotApplied = (eligRes.data?.attendanceRecords || []).filter(
        (r) => r.eligible && !appliedVolIds.has(r.volunteer_id)
      );
      setCreateAppVolunteers(presentNotApplied);
    } catch (err) {
      setCreateAppVolunteers([]);
      toast.error(err.response?.data?.error || 'Failed to load eligible volunteers.');
    } finally {
      setLoadingCreateAppVols(false);
    }
  };

  const openCreateAppModal = () => {
    if (!windows.length) {
      toast.warning('Create an OD Application Window first before adding an application.');
      return;
    }
    const defaultWinId = appFilters.eventId
      ? String(windows.find((w) => String(w.event_id) === String(appFilters.eventId))?.id || windows[0].id)
      : String(windows[0].id);
    setCreateAppForm({
      od_window_id: defaultWinId,
      volunteer_id: '',
      reason: '',
      status: 'approved',
      admin_remarks: ''
    });
    setCreateAppModal(true);
    loadEligibleVolunteersForWindow(defaultWinId);
  };

  const handleCreateAdminApplication = async (e) => {
    e.preventDefault();
    if (!createAppForm.od_window_id || !createAppForm.volunteer_id) {
      toast.warning('Select both an OD window and an eligible PRESENT volunteer.');
      return;
    }
    setSavingCreateApp(true);
    try {
      const res = await api.post('/od/admin/applications', {
        od_window_id: Number(createAppForm.od_window_id),
        volunteer_id: Number(createAppForm.volunteer_id),
        reason: createAppForm.reason,
        status: createAppForm.status,
        admin_remarks: createAppForm.admin_remarks
      });
      toast.success(res.data?.message || 'OD application created.', 'Application Added');
      setCreateAppModal(false);
      await Promise.all([loadApplications(), loadWindows({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create OD application.');
    } finally {
      setSavingCreateApp(false);
    }
  };

  const openEditAppModal = (app) => {
    setEditAppForm({
      status: app.status || 'pending',
      reason: app.reason || '',
      admin_remarks: app.admin_remarks || ''
    });
    setEditAppModal(app);
  };

  const handleUpdateApplication = async (e) => {
    e.preventDefault();
    if (!editAppModal) return;
    setSavingEditApp(true);
    try {
      const res = await api.put(`/od/admin/applications/${editAppModal.id}`, editAppForm);
      toast.success(res.data?.message || 'OD application updated.', 'Application Updated');
      setEditAppModal(null);
      await Promise.all([loadApplications(), loadWindows({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update OD application.');
    } finally {
      setSavingEditApp(false);
    }
  };

  const executeDeleteApplications = async (targetApps) => {
    setStatusBusy(true);
    try {
      if (targetApps.length === 1) {
        const res = await api.delete(`/od/admin/applications/${targetApps[0].id}`);
        toast.success(res.data?.message || 'OD application deleted.', 'Application Deleted');
      } else {
        const res = await api.post('/od/admin/applications/bulk-delete', {
          application_ids: targetApps.map((a) => a.id)
        });
        toast.success(
          res.data?.message || `${targetApps.length} OD applications deleted.`,
          'Applications Deleted'
        );
      }
      const deletedSet = new Set(targetApps.map((a) => a.id));
      setSelectedAppIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setStatusConfirm(null);
      await Promise.all([loadApplications(), loadWindows({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete OD application(s).');
    } finally {
      setStatusBusy(false);
    }
  };

  const requestDeleteApplications = (appsOrApp) => {
    const targetApps = Array.isArray(appsOrApp) ? appsOrApp : [appsOrApp];
    if (!targetApps.length) return;
    const isSingle = targetApps.length === 1;
    setStatusConfirm({
      variant: 'danger',
      title: isSingle
        ? 'Delete OD Application?'
        : `Delete ${targetApps.length} Selected OD Applications?`,
      description: isSingle
        ? 'This permanently removes this volunteer OD application record. Event attendance records remain intact.'
        : `This permanently deletes ${targetApps.length} selected OD application records. Event attendance records remain intact.`,
      confirmLabel: isSingle ? 'Delete Application' : `Delete ${targetApps.length} Applications`,
      details: isSingle ? (
        <div>
          <strong className="text-[#172033]">{targetApps[0].volunteer_name}</strong> (
          {targetApps[0].reg_code}) &middot; {targetApps[0].event_title}
        </div>
      ) : (
        <div>
          <strong className="text-[#172033]">{targetApps.length} applications</strong> selected for
          permanent deletion
        </div>
      ),
      action: () => executeDeleteApplications(targetApps)
    });
  };

  const openDecisionDialog = (appsOrApp, decision) => {
    const targetApps = Array.isArray(appsOrApp) ? appsOrApp : [appsOrApp];
    if (targetApps.length === 0) return;
    setDecisionRemarks(targetApps.length === 1 ? targetApps[0].admin_remarks || '' : '');
    setDecisionModal({ apps: targetApps, decision });
  };

  const executeDecision = async (e) => {
    e.preventDefault();
    if (!decisionModal || !decisionModal.apps?.length) return;
    setDecidingBusy(true);
    try {
      const targetApps = decisionModal.apps;
      if (targetApps.length === 1) {
        const singleApp = targetApps[0];
        await api.patch(`/od/admin/applications/${singleApp.id}/decision`, {
          decision: decisionModal.decision,
          admin_remarks: decisionRemarks
        });
        toast.success(
          `Application ${decisionModal.decision === 'approved' ? 'approved' : 'rejected'} for ${
            singleApp.volunteer_name
          }.`,
          decisionModal.decision === 'approved' ? 'OD Approved' : 'OD Rejected'
        );
      } else {
        const res = await api.patch('/od/admin/applications/bulk-decision', {
          application_ids: targetApps.map((a) => a.id),
          decision: decisionModal.decision,
          admin_remarks: decisionRemarks
        });
        toast.success(
          res.data?.message ||
            `${targetApps.length} applications ${
              decisionModal.decision === 'approved' ? 'approved' : 'rejected'
            }.`,
          decisionModal.decision === 'approved' ? 'Bulk OD Approved' : 'Bulk OD Rejected'
        );
      }

      const decidedIdSet = new Set(targetApps.map((a) => a.id));
      setSelectedAppIds((prev) => prev.filter((id) => !decidedIdSet.has(id)));
      setDecisionModal(null);
      await Promise.all([loadApplications(), loadWindows({ silent: true })]);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to record OD decision.');
    } finally {
      setDecidingBusy(false);
    }
  };

  useEffect(() => {
    const visibleSet = new Set(applications.map((a) => a.id));
    setSelectedAppIds((prev) => {
      const pruned = prev.filter((id) => visibleSet.has(id));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [applications]);

  const selectedIdSet = useMemo(() => new Set(selectedAppIds), [selectedAppIds]);
  const allVisibleIds = useMemo(() => applications.map((a) => a.id), [applications]);
  const pendingVisibleIds = useMemo(
    () => applications.filter((a) => a.status === 'pending').map((a) => a.id),
    [applications]
  );
  const selectedApps = useMemo(
    () => applications.filter((a) => selectedIdSet.has(a.id)),
    [applications, selectedIdSet]
  );
  const allVisibleSelected =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIdSet.has(id));

  const toggleAppSelection = (appId) => {
    setSelectedAppIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const toggleIdsSelection = (ids) => {
    if (!ids.length) return;
    setSelectedAppIds((prev) => {
      const prevSet = new Set(prev);
      const everySelected = ids.every((id) => prevSet.has(id));
      if (everySelected) {
        const removeSet = new Set(ids);
        return prev.filter((id) => !removeSet.has(id));
      }
      const next = [...prev];
      for (const id of ids) {
        if (!prevSet.has(id)) next.push(id);
      }
      return next;
    });
  };

  const toggleAllVisibleSelection = () => toggleIdsSelection(allVisibleIds);
  const selectPendingVisible = () => setSelectedAppIds(pendingVisibleIds);
  const clearAppSelection = () => setSelectedAppIds([]);

  // Group applications by existing event_id for Section 7 ("Display all OD applications grouped by their existing event")
  const groupedApplications = useMemo(() => {
    const map = new Map();
    for (const app of applications) {
      if (!map.has(app.event_id)) {
        map.set(app.event_id, {
          event_id: app.event_id,
          event_title: app.event_title,
          event_date: app.event_date,
          event_start_time: app.event_start_time,
          event_end_time: app.event_end_time,
          event_venue: app.event_venue,
          event_unit_number: app.event_unit_number,
          effective_window_status: app.effective_window_status,
          closing_display: app.closing_display,
          items: []
        });
      }
      map.get(app.event_id).items.push(app);
    }
    return Array.from(map.values());
  }, [applications]);

  const hasAppFilters = Boolean(appFilters.eventId || appFilters.status || appFilters.search);
  const resetAppFilters = () => setAppFilters({ eventId: '', status: '', search: '' });

  return (
    <div className="space-y-6">
      <PageHero
        badges={[
          { label: `${summary.openWindows} Open Windows`, tone: summary.openWindows > 0 ? 'success' : 'neutral', dot: summary.openWindows > 0 },
          { label: `${summary.pendingApplications} Pending Review` },
          { label: `${summary.approvedApplications} Approved` }
        ]}
        title="On-Duty (OD) Management"
        subtitle="Configure OD application windows directly from existing NSS events, verify PRESENT attendance eligibility, and review volunteer applications."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors duration-150 shadow-sm"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} /> Create OD Application Window
          </button>
        }
      />

      <AlertBanner type="error">{error}</AlertBanner>

      {/* V14 Bento Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="OD Windows"
          value={summary.totalWindows}
          subtext={`${summary.openWindows} live · ${summary.scheduledWindows} scheduled`}
          icon={CalendarDays}
          accent="crimson"
        />
        <StatCard
          label="Pending Review"
          value={summary.pendingApplications}
          subtext="Awaiting admin decision"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Approved ODs"
          value={summary.approvedApplications}
          subtext="Verified present grants"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="Total Applications"
          value={summary.totalApplications}
          subtext={`${summary.rejectedApplications} rejected`}
          icon={ClipboardCheck}
          tone="navy"
        />
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-2.5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[#F1F5F9]">
          <button
            type="button"
            onClick={() => setActiveTab('windows')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              activeTab === 'windows'
                ? 'bg-[#172033] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#172033]'
            }`}
          >
            <CalendarDays className="w-4 h-4" strokeWidth={1.6} />
            OD Application Windows ({windows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              activeTab === 'applications'
                ? 'bg-[#172033] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#172033]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" strokeWidth={1.6} />
            Application Review &amp; History ({summary.totalApplications})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'applications' && (
            <button
              type="button"
              onClick={openCreateAppModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} /> Add OD Application
            </button>
          )}
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FEF2F2] hover:bg-red-100 text-[#991B1B] border border-[#FECACA] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} /> New Window
          </button>
        </div>
      </div>

      {/* TAB 1: Configured OD Windows */}
      {activeTab === 'windows' && (
        <div className="space-y-4">
          {loadingWindows ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <TableSkeleton rows={4} columns={4} />
            </div>
          ) : windows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              <EmptyState
                icon={FileCheck2}
                title="No OD Application Windows Configured"
                description="Select an existing NSS event to configure opening and closing schedules for eligible PRESENT volunteers."
                action={
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Create OD Application Window
                  </button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {windows.map((win) => (
                <div
                  key={win.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-semibold">
                            {win.event_unit_number || 'ALL UNITS'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] font-mono text-xs tabular-nums">
                            {win.event_date}
                          </span>
                        </div>
                        <h2 className="text-base sm:text-lg font-semibold text-[#172033]">
                          {win.event_title}
                        </h2>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          WINDOW_STATUS_STYLES[win.effective_status] || WINDOW_STATUS_STYLES.closed
                        }`}
                      >
                        {win.status_label}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#475569] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3">
                      <div>
                        <span className="text-[#64748B] block">Opening (IST)</span>
                        <strong className="font-medium text-[#172033] tabular-nums">
                          {win.opening_display}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Closing (IST)</span>
                        <strong className="font-medium text-[#172033] tabular-nums">
                          {win.closing_display}
                        </strong>
                      </div>
                    </div>

                    {win.instructions && (
                      <p className="text-xs text-[#64748B] leading-relaxed line-clamp-2">
                        <strong className="text-[#172033]">Instructions:</strong> {win.instructions}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#15803D] font-semibold border border-emerald-200">
                        {win.present_count} Present (Eligible)
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-50 text-[#172033] font-medium border border-[#E2E8F0]">
                        {win.total_applications} Applied ({win.pending_applications} Pending ·{' '}
                        {win.approved_applications} Approved)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => {
                        setAppFilters((prev) => ({ ...prev, eventId: String(win.event_id) }));
                        setActiveTab('applications');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#172033] hover:bg-[#091442] text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" /> View Applications ({win.total_applications})
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(win)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>

                      {win.effective_status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => requestStatusChange(win, 'publish')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          Publish
                        </button>
                      )}

                      {(win.effective_status === 'open' || win.effective_status === 'scheduled') && (
                        <button
                          type="button"
                          onClick={() => requestStatusChange(win, 'manually_closed')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" /> Manual Close
                        </button>
                      )}

                      {win.effective_status === 'manually_closed' && (
                        <button
                          type="button"
                          onClick={() => requestStatusChange(win, 'reopen')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] border border-blue-200 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reopen
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => requestDeleteWindow(win)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer"
                        title="Delete OD Window"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OD Application Review & History Grouped by Event */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={1.6} />
                <input
                  type="text"
                  placeholder="Search volunteer, Reg ID, department..."
                  value={appFilters.search}
                  onChange={(e) => setAppFilters((prev) => ({ ...prev, search: e.target.value }))}
                  className="w-full h-[42px] rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B] pl-9 pr-3 text-sm text-[#172033] placeholder-[#64748B]"
                />
              </div>

              <ModernSelect
                highlightActive
                searchable
                value={appFilters.eventId}
                onChange={(e) => setAppFilters((prev) => ({ ...prev, eventId: e.target.value }))}
                options={[
                  { value: '', label: 'All Events' },
                  ...windows.map((w) => ({
                    value: String(w.event_id),
                    label: `${w.event_title} (${w.event_date})`
                  }))
                ]}
              />

              <ModernSelect
                highlightActive
                value={appFilters.status}
                onChange={(e) => setAppFilters((prev) => ({ ...prev, status: e.target.value }))}
                options={[
                  { value: '', label: 'All Application Statuses' },
                  { value: 'pending', label: 'Pending Review' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'rejected', label: 'Rejected' }
                ]}
              />
            </div>
          </div>

          {/* Bulk / Group Selection Toolbar */}
          {!loadingApps && applications.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] px-4 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <ModernCheckbox
                  id="od_select_all_visible"
                  name="select_all_visible"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisibleSelection}
                  label={`Select All Applied (${applications.length})`}
                />

                {pendingVisibleIds.length > 0 && pendingVisibleIds.length < applications.length && (
                  <button
                    type="button"
                    onClick={selectPendingVisible}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-[#B45309] border border-amber-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Select Pending ({pendingVisibleIds.length})
                  </button>
                )}

                {selectedAppIds.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAppSelection}
                    className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              {selectedApps.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-xs font-semibold tabular-nums">
                    {selectedApps.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => openDecisionDialog(selectedApps, 'approved')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve Selected ({selectedApps.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => openDecisionDialog(selectedApps, 'rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject Selected ({selectedApps.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteApplications(selectedApps)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedApps.length})
                  </button>
                </div>
              )}
            </div>
          )}

          {loadingApps ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <TableSkeleton rows={5} columns={6} />
            </div>
          ) : groupedApplications.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
              {hasAppFilters ? (
                <NoSearchResults
                  title="No OD Applications Match Filters"
                  description="No volunteer OD applications match your search or filter selections."
                  onReset={resetAppFilters}
                />
              ) : (
                <EmptyState
                  icon={ClipboardCheck}
                  title="No OD Applications Submitted Yet"
                  description="Eligible volunteers with verified PRESENT attendance will appear here once they submit OD applications or are added by an admin."
                  action={
                    windows.length > 0 ? (
                      <button
                        type="button"
                        onClick={openCreateAppModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <UserPlus className="w-4 h-4" /> Add OD Application
                      </button>
                    ) : null
                  }
                />
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {groupedApplications.map((group) => {
                const groupIds = group.items.map((item) => item.id);
                const groupSelectedApps = group.items.filter((item) => selectedIdSet.has(item.id));
                const allGroupSelected =
                  groupIds.length > 0 && groupSelectedApps.length === groupIds.length;

                return (
                <div
                  key={group.event_id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] overflow-hidden"
                >
                  {/* Group Header tied strictly to existing Event */}
                  <div className="px-5 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <ModernCheckbox
                        id={`od_select_group_${group.event_id}`}
                        name={`select_group_${group.event_id}`}
                        checked={allGroupSelected}
                        onChange={() => toggleIdsSelection(groupIds)}
                        ariaLabel={`Select all applications for ${group.event_title}`}
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#172033]">
                            {group.event_title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md bg-[#EEF2FF] text-[#0F1F5C] font-mono text-xs font-semibold">
                            {group.event_unit_number || 'ALL UNITS'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              WINDOW_STATUS_STYLES[group.effective_window_status] ||
                              WINDOW_STATUS_STYLES.closed
                            }`}
                          >
                            Window: {group.effective_window_status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-[#64748B] mt-1 flex flex-wrap gap-3 tabular-nums">
                          <span>{group.event_date}</span>
                          <span>&middot; {group.event_venue}</span>
                          <span>&middot; Deadline: {group.closing_display}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {groupSelectedApps.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => openDecisionDialog(groupSelectedApps, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve ({groupSelectedApps.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => openDecisionDialog(groupSelectedApps, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject ({groupSelectedApps.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteApplications(groupSelectedApps)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete ({groupSelectedApps.length})
                          </button>
                        </>
                      )}
                      <span className="text-xs font-mono font-semibold text-[#475569] tabular-nums">
                        {groupSelectedApps.length > 0 ? `${groupSelectedApps.length}/` : ''}
                        {group.items.length} application{group.items.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  {/* Mobile View */}
                  <div className="md:hidden divide-y divide-[#E2E8F0]">
                    {group.items.map((app) => {
                      const isSelected = selectedIdSet.has(app.id);
                      return (
                      <div
                        key={app.id}
                        className={`p-4 space-y-3 transition-colors ${
                          isSelected ? 'bg-[#FEF2F2]/60' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <ModernCheckbox
                              id={`od_app_mob_${app.id}`}
                              name={`select_app_mob_${app.id}`}
                              checked={isSelected}
                              onChange={() => toggleAppSelection(app.id)}
                              ariaLabel={`Select ${app.volunteer_name}`}
                              className="mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-[#172033]">
                                {app.volunteer_name}
                              </div>
                              <div className="text-xs font-mono text-[#991B1B] mt-0.5">
                                {app.reg_code} &middot; {app.univ_reg_no}
                              </div>
                              <div className="text-xs text-[#64748B]">
                                {app.volunteer_unit} &middot; {app.department}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize border ${
                              APP_STATUS_STYLES[app.status] || APP_STATUS_STYLES.pending
                            }`}
                          >
                            {app.status}
                          </span>
                        </div>

                        <div className="text-xs text-[#475569] space-y-1 bg-[#F8FAFC] rounded-xl p-2.5 border border-[#E2E8F0]">
                          <div>
                            <strong className="text-[#15803D]">Attendance:</strong> PRESENT (
                            {app.attendance_method || 'verified'})
                          </div>
                          {app.reason && (
                            <div>
                              <strong className="text-[#172033]">Volunteer Note:</strong> {app.reason}
                            </div>
                          )}
                          <div>
                            <strong className="text-[#172033]">Applied:</strong>{' '}
                            {new Date(app.applied_at).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata'
                            })}
                          </div>
                          {app.decided_at && (
                            <div className="pt-1 border-t border-[#E2E8F0]">
                              <strong className="text-[#172033]">Decision:</strong> By{' '}
                              {app.decided_by_name || 'Admin'} on{' '}
                              {new Date(app.decided_at).toLocaleString('en-IN', {
                                timeZone: 'Asia/Kolkata'
                              })}
                              {app.admin_remarks && (
                                <div className="text-[#64748B] mt-0.5">
                                  Remarks: {app.admin_remarks}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openDecisionDialog(app, 'approved')}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => openDecisionDialog(app, 'rejected')}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditAppModal(app)}
                            className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteApplications(app)}
                            className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-white border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                          <th className="py-3 pl-4 pr-2 w-10">
                            <ModernCheckbox
                              id={`od_select_tbl_${group.event_id}`}
                              name={`select_tbl_${group.event_id}`}
                              checked={allGroupSelected}
                              onChange={() => toggleIdsSelection(groupIds)}
                              ariaLabel={`Select all rows in ${group.event_title}`}
                            />
                          </th>
                          <th className="py-3 px-4">Volunteer</th>
                          <th className="py-3 px-4">Unit &amp; Dept</th>
                          <th className="py-3 px-4">Attendance &amp; Applied</th>
                          <th className="py-3 px-4">Status &amp; Audit History</th>
                          <th className="py-3 px-4 text-right">Review Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {group.items.map((app) => {
                          const isSelected = selectedIdSet.has(app.id);
                          return (
                          <tr
                            key={app.id}
                            className={`transition-colors ${
                              isSelected ? 'bg-[#FEF2F2]/60' : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <td className="py-3.5 pl-4 pr-2 align-top">
                              <ModernCheckbox
                                id={`od_app_tbl_${app.id}`}
                                name={`select_app_tbl_${app.id}`}
                                checked={isSelected}
                                onChange={() => toggleAppSelection(app.id)}
                                ariaLabel={`Select ${app.volunteer_name}`}
                                className="mt-0.5"
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#172033]">
                                {app.volunteer_name}
                              </div>
                              <div className="text-xs font-mono text-[#991B1B] tabular-nums">
                                {app.reg_code} &middot; {app.univ_reg_no}
                              </div>
                              <div className="text-xs text-[#64748B]">{app.volunteer_email}</div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#475569]">
                              <div className="font-mono font-semibold text-[#0F1F5C]">
                                {app.volunteer_unit}
                              </div>
                              <div>{app.department}</div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#475569] space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#15803D] font-semibold border border-emerald-200">
                                <UserCheck className="w-3 h-3" /> PRESENT
                              </span>
                              <div className="text-[#64748B] tabular-nums">
                                {new Date(app.applied_at).toLocaleString('en-IN', {
                                  timeZone: 'Asia/Kolkata'
                                })}
                              </div>
                              {app.reason && (
                                <div className="text-[#172033] max-w-xs truncate" title={app.reason}>
                                  Note: {app.reason}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs space-y-1">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full font-semibold capitalize border ${
                                  APP_STATUS_STYLES[app.status] || APP_STATUS_STYLES.pending
                                }`}
                              >
                                {app.status}
                              </span>
                              {app.decided_at ? (
                                <div className="text-[#64748B] space-y-0.5">
                                  <div className="flex items-center gap-1">
                                    <History className="w-3 h-3 shrink-0" />
                                    <span>
                                      {app.decided_by_name || 'Admin'} &middot;{' '}
                                      {new Date(app.decided_at).toLocaleString('en-IN', {
                                        timeZone: 'Asia/Kolkata'
                                      })}
                                    </span>
                                  </div>
                                  {app.admin_remarks && (
                                    <div className="text-[#172033] italic">
                                      &ldquo;{app.admin_remarks}&rdquo;
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="text-[#64748B]">Awaiting admin decision</div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openDecisionDialog(app, 'approved')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDecisionDialog(app, 'rejected')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Reject
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditAppModal(app)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] text-xs font-semibold cursor-pointer"
                                  title="Edit Application"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteApplications(app)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold cursor-pointer"
                                  title="Delete Application"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT OD WINDOW MODAL */}
      {windowModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingWindow && setWindowModal(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-[0_20px_48px_-8px_rgba(15,23,42,0.22)] border border-[#E2E8F0] p-5 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <h2 className="text-lg font-bold text-[#172033]">
                  {windowModal.mode === 'create'
                    ? 'Create OD Application Window'
                    : 'Configure OD Application Window'}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Select an existing NSS event to retrieve verified attendance eligibility and set OD timing (Asia/Kolkata IST).
                </p>
              </div>
              <button
                type="button"
                disabled={savingWindow}
                onClick={() => setWindowModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWindow} className="space-y-5 text-sm">
              {/* Step 1: Select Existing Event (Create) OR Read-only summary (Edit) */}
              {windowModal.mode === 'create' ? (
                <ModernSelect
                  id="od_existing_event"
                  name="event_id"
                  label="Select Existing NSS Event"
                  placeholder="Search existing events by title, venue, or unit..."
                  searchable
                  required
                  value={selectedEventId}
                  onChange={handleSelectExistingEvent}
                  options={selectableEvents.map((ev) => ({
                    value: String(ev.id),
                    label: `${ev.title} (${ev.event_date}) · ${ev.present_count} Present${
                      ev.od_window_id ? ` [Window: ${ev.od_window_status}]` : ''
                    }`
                  }))}
                />
              ) : null}

              {/* Auto-Retrieved Read-Only Event & Attendance Eligibility Box */}
              {loadingEligibility ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <LoadingIndicator label="Retrieving event details & attendance records..." size="sm" />
                </div>
              ) : (
                eventEligibility?.event && (
                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
                          Existing Event (Read-Only)
                        </span>
                        <h3 className="text-base font-bold text-[#172033]">
                          {eventEligibility.event.title}
                        </h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-md bg-white border border-[#E2E8F0] font-mono text-xs font-semibold text-[#0F1F5C]">
                        {eventEligibility.event.unit_number || 'ALL UNITS'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-[#475569] tabular-nums">
                      <div className="flex items-center gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>Date: {eventEligibility.event.event_date}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>
                          {eventEligibility.event.start_time} &ndash; {eventEligibility.event.end_time}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
                        <span className="truncate">{eventEligibility.event.venue}</span>
                      </div>
                    </div>

                    {eventEligibility.event.description && (
                      <p className="text-xs text-[#64748B] leading-relaxed">
                        {eventEligibility.event.description}
                      </p>
                    )}

                    {/* Attendance Summary */}
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-[#15803D] border border-emerald-200 font-semibold">
                          PRESENT (Eligible): {eventEligibility.summary.presentCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-[#D97706] border border-amber-200 font-semibold">
                          Unverified Check-in: {eventEligibility.summary.unverifiedCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[#64748B] border border-[#E2E8F0] font-semibold">
                          Absent / Not Eligible: {eventEligibility.summary.absentCount}
                        </span>
                      </div>

                      {eventEligibility.attendanceRecords.length > 0 ? (
                        <div className="max-h-36 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0] text-xs">
                          {eventEligibility.attendanceRecords.map((rec) => (
                            <div
                              key={rec.volunteer_id}
                              className="px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-semibold text-[#172033]">
                                  {rec.volunteer_name}
                                </span>{' '}
                                <span className="font-mono text-[#64748B]">({rec.reg_code})</span>
                              </div>
                              <span
                                className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  rec.eligible
                                    ? 'bg-emerald-50 text-[#15803D]'
                                    : rec.attendance_status === 'UNVERIFIED'
                                    ? 'bg-amber-50 text-[#D97706]'
                                    : 'bg-slate-100 text-[#64748B]'
                                }`}
                              >
                                {rec.attendance_label}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                          No recorded attendance or approved sign-ups found for this event yet. Only volunteers marked PRESENT (verified) will be eligible once they appear in Attendance.
                        </p>
                      )}

                      {windowModal.mode === 'create' && eventEligibility.existingWindow && (
                        <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2 font-medium">
                          An OD window already exists for this event ({eventEligibility.existingWindow.effective_status}). Close this dialog and edit the existing window instead.
                        </p>
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Step 2: OD Schedule & Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ModernDatePicker
                  id="od_open_date"
                  name="open_date"
                  label="Application Opening Date (IST)"
                  minDate="2020-01-01"
                  value={winForm.open_date}
                  onChange={(e) => setWinForm((prev) => ({ ...prev, open_date: e.target.value }))}
                  required
                />
                <FloatingInput
                  id="od_open_time"
                  name="open_time"
                  type="time"
                  label="Application Opening Time (IST)"
                  value={winForm.open_time}
                  onChange={(e) => setWinForm((prev) => ({ ...prev, open_time: e.target.value }))}
                  required
                />
                <ModernDatePicker
                  id="od_close_date"
                  name="close_date"
                  label="Application Closing Date (IST)"
                  minDate="2020-01-01"
                  value={winForm.close_date}
                  onChange={(e) => setWinForm((prev) => ({ ...prev, close_date: e.target.value }))}
                  required
                />
                <FloatingInput
                  id="od_close_time"
                  name="close_time"
                  type="time"
                  label="Application Closing Time (IST)"
                  value={winForm.close_time}
                  onChange={(e) => setWinForm((prev) => ({ ...prev, close_time: e.target.value }))}
                  required
                />
              </div>

              <ModernTextarea
                id="od_instructions"
                name="instructions"
                label="Instructions for Volunteers"
                hint="Optional"
                rows={3}
                placeholder="Mention department approval instructions, class periods covered, or required remarks..."
                value={winForm.instructions}
                onChange={(e) => setWinForm((prev) => ({ ...prev, instructions: e.target.value }))}
              />

              <div>
                <FieldLabel>Window Publishing Mode</FieldLabel>
                <ChoiceGroup
                  id="od_action"
                  name="action"
                  variant="segmented"
                  layout="grid-2"
                  value={winForm.action}
                  onChange={(e) => setWinForm((prev) => ({ ...prev, action: e.target.value }))}
                  options={[
                    { value: 'publish', label: 'Publish / Schedule (Auto IST)' },
                    { value: 'draft', label: 'Save as Draft' }
                  ]}
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={savingWindow}
                  onClick={() => setWindowModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    savingWindow ||
                    (windowModal.mode === 'create' &&
                      (!selectedEventId || Boolean(eventEligibility?.existingWindow)))
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  {savingWindow && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingWindow
                    ? 'Saving...'
                    : windowModal.mode === 'create'
                    ? 'Create OD Window'
                    : 'Save OD Window'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN DECISION MODAL (Single or Group Approve / Reject + Remarks) */}
      {decisionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !decidingBusy && setDecisionModal(null)}
        >
          <div
            className="nss-modal-enter bg-white rounded-2xl max-w-md w-full shadow-[0_20px_48px_-8px_rgba(15,23,42,0.22)] border border-[#E2E8F0] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-bold text-[#172033]">
                {decisionModal.apps.length > 1
                  ? decisionModal.decision === 'approved'
                    ? `Approve ${decisionModal.apps.length} OD Applications`
                    : `Reject ${decisionModal.apps.length} OD Applications`
                  : decisionModal.decision === 'approved'
                  ? 'Approve OD Application'
                  : 'Reject OD Application'}
              </h2>
              <button
                type="button"
                disabled={decidingBusy}
                onClick={() => setDecisionModal(null)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {decisionModal.apps.length === 1 ? (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-1">
                <div className="font-semibold text-[#172033]">
                  {decisionModal.apps[0].volunteer_name}
                </div>
                <div className="font-mono text-[#991B1B]">
                  {decisionModal.apps[0].reg_code} &middot; {decisionModal.apps[0].univ_reg_no}
                </div>
                <div className="text-[#64748B]">
                  Event: {decisionModal.apps[0].event_title} ({decisionModal.apps[0].event_date})
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#172033]">
                    {decisionModal.apps.length} selected applications
                  </span>
                  <span className="text-[#64748B] tabular-nums">
                    {decisionModal.apps.filter((a) => a.status === 'pending').length} pending
                    {decisionModal.apps.some((a) => a.status !== 'pending')
                      ? ` · ${decisionModal.apps.filter((a) => a.status !== 'pending').length} already decided`
                      : ''}
                  </span>
                </div>
                <div className="max-h-32 overflow-y-auto divide-y divide-[#E2E8F0] bg-white rounded-lg border border-[#E2E8F0]">
                  {decisionModal.apps.map((app) => (
                    <div
                      key={app.id}
                      className="px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-[#172033] truncate">
                        {app.volunteer_name}{' '}
                        <span className="font-mono text-[#64748B]">({app.reg_code})</span>
                      </span>
                      <span className="text-[11px] capitalize text-[#64748B] shrink-0">
                        {app.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={executeDecision} className="space-y-4">
              <ModernTextarea
                id="od_admin_remarks"
                name="admin_remarks"
                label={
                  decisionModal.apps.length > 1
                    ? 'Shared Administrative Remarks'
                    : 'Administrative Remarks'
                }
                hint="Optional"
                rows={3}
                placeholder={
                  decisionModal.apps.length > 1
                    ? 'Optional remarks applied to all selected volunteers in this batch...'
                    : 'Add remarks for academic/department verification or rejection reason...'
                }
                value={decisionRemarks}
                onChange={(e) => setDecisionRemarks(e.target.value)}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={decidingBusy}
                  onClick={() => setDecisionModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={decidingBusy}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                    decisionModal.decision === 'approved'
                      ? 'bg-[#15803D] hover:bg-emerald-800'
                      : 'bg-[#DC2626] hover:bg-red-700'
                  }`}
                >
                  {decidingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {decisionModal.apps.length > 1
                    ? decisionModal.decision === 'approved'
                      ? `Confirm Bulk Approval (${decisionModal.apps.length})`
                      : `Confirm Bulk Rejection (${decisionModal.apps.length})`
                    : decisionModal.decision === 'approved'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN CREATE OD APPLICATION MODAL (Eligible PRESENT Volunteers) */}
      {createAppModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingCreateApp && setCreateAppModal(false)}
        >
          <div
            className="nss-modal-enter bg-white rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-[0_20px_48px_-8px_rgba(15,23,42,0.22)] border border-[#E2E8F0] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#172033]">Add OD Application</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Create an OD application for a volunteer with verified PRESENT attendance.
                </p>
              </div>
              <button
                type="button"
                disabled={savingCreateApp}
                onClick={() => setCreateAppModal(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAdminApplication} className="space-y-4 text-sm">
              <ModernSelect
                id="od_create_app_window"
                name="od_window_id"
                label="OD Event Window"
                searchable
                required
                value={createAppForm.od_window_id}
                onChange={(e) => {
                  const nextWinId = e.target.value;
                  setCreateAppForm((prev) => ({ ...prev, od_window_id: nextWinId, volunteer_id: '' }));
                  loadEligibleVolunteersForWindow(nextWinId);
                }}
                options={windows.map((w) => ({
                  value: String(w.id),
                  label: `${w.event_title} (${w.event_date}) · ${w.status_label}`
                }))}
              />

              {loadingCreateAppVols ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <LoadingIndicator label="Loading eligible PRESENT volunteers..." size="sm" />
                </div>
              ) : createAppVolunteers.length === 0 ? (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
                  All verified PRESENT volunteers for this event already have OD applications, or no verified PRESENT attendance exists yet.
                </p>
              ) : (
                <ModernSelect
                  id="od_create_app_volunteer"
                  name="volunteer_id"
                  label="Eligible PRESENT Volunteer"
                  placeholder="Search by volunteer name or Reg ID..."
                  searchable
                  required
                  value={createAppForm.volunteer_id}
                  onChange={(e) =>
                    setCreateAppForm((prev) => ({ ...prev, volunteer_id: e.target.value }))
                  }
                  options={createAppVolunteers.map((v) => ({
                    value: String(v.volunteer_id),
                    label: `${v.volunteer_name} (${v.reg_code} · ${v.unit_number})`
                  }))}
                />
              )}

              <div>
                <FieldLabel>Initial Application Status</FieldLabel>
                <ChoiceGroup
                  id="od_create_app_status"
                  name="status"
                  variant="segmented"
                  layout="grid-3"
                  value={createAppForm.status}
                  onChange={(e) =>
                    setCreateAppForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  options={[
                    { value: 'pending', label: 'Pending' },
                    { value: 'approved', label: 'Approved' },
                    { value: 'rejected', label: 'Rejected' }
                  ]}
                />
              </div>

              <ModernTextarea
                id="od_create_app_reason"
                name="reason"
                label="Volunteer Note / Class Details"
                hint="Optional"
                rows={2}
                placeholder="Class periods or academic session missed during the event..."
                value={createAppForm.reason}
                onChange={(e) =>
                  setCreateAppForm((prev) => ({ ...prev, reason: e.target.value }))
                }
              />

              <ModernTextarea
                id="od_create_app_remarks"
                name="admin_remarks"
                label="Administrative Remarks"
                hint="Optional"
                rows={2}
                placeholder="Admin approval note or remarks..."
                value={createAppForm.admin_remarks}
                onChange={(e) =>
                  setCreateAppForm((prev) => ({ ...prev, admin_remarks: e.target.value }))
                }
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={savingCreateApp}
                  onClick={() => setCreateAppModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCreateApp || !createAppForm.volunteer_id}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F1F5C] hover:bg-[#172E7C] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingCreateApp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingCreateApp ? 'Saving...' : 'Create Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN EDIT OD APPLICATION MODAL */}
      {editAppModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingEditApp && setEditAppModal(null)}
        >
          <div
            className="nss-modal-enter bg-white rounded-2xl max-w-md w-full shadow-[0_20px_48px_-8px_rgba(15,23,42,0.22)] border border-[#E2E8F0] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#172033]">Edit OD Application</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Update application status, volunteer note, or administrative remarks.
                </p>
              </div>
              <button
                type="button"
                disabled={savingEditApp}
                onClick={() => setEditAppModal(null)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-1">
              <div className="font-semibold text-[#172033]">{editAppModal.volunteer_name}</div>
              <div className="font-mono text-[#991B1B]">
                {editAppModal.reg_code} &middot; {editAppModal.univ_reg_no}
              </div>
              <div className="text-[#64748B]">
                Event: {editAppModal.event_title} ({editAppModal.event_date})
              </div>
            </div>

            <form onSubmit={handleUpdateApplication} className="space-y-4 text-sm">
              <div>
                <FieldLabel>Application Status</FieldLabel>
                <ChoiceGroup
                  id="od_edit_app_status"
                  name="status"
                  variant="segmented"
                  layout="grid-3"
                  value={editAppForm.status}
                  onChange={(e) =>
                    setEditAppForm((prev) => ({ ...prev, status: e.target.value }))
                  }
                  options={[
                    { value: 'pending', label: 'Pending' },
                    { value: 'approved', label: 'Approved' },
                    { value: 'rejected', label: 'Rejected' }
                  ]}
                />
              </div>

              <ModernTextarea
                id="od_edit_app_reason"
                name="reason"
                label="Volunteer Note / Reason"
                hint="Optional"
                rows={2}
                placeholder="Class periods or reason submitted by volunteer..."
                value={editAppForm.reason}
                onChange={(e) =>
                  setEditAppForm((prev) => ({ ...prev, reason: e.target.value }))
                }
              />

              <ModernTextarea
                id="od_edit_app_remarks"
                name="admin_remarks"
                label="Administrative Remarks"
                hint="Optional"
                rows={3}
                placeholder="Verification or review remarks..."
                value={editAppForm.admin_remarks}
                onChange={(e) =>
                  setEditAppForm((prev) => ({ ...prev, admin_remarks: e.target.value }))
                }
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={savingEditApp}
                  onClick={() => setEditAppModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditApp}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingEditApp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {savingEditApp ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        open={Boolean(statusConfirm)}
        onClose={() => !statusBusy && setStatusConfirm(null)}
        onConfirm={() => statusConfirm?.action?.()}
        loading={statusBusy}
        variant={statusConfirm?.variant || 'primary'}
        title={statusConfirm?.title || ''}
        description={statusConfirm?.description || ''}
        confirmLabel={statusConfirm?.confirmLabel || 'Confirm'}
        details={statusConfirm?.details || null}
      />
    </div>
  );
}
