import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bot,
  CalendarDays,
  Check,
  ClipboardCheck,
  Copy,
  Edit3,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
  X
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import ConfirmationModal from '../../components/ui/ConfirmationModal';
import EmptyState from '../../components/ui/EmptyState';
import ModernDatePicker from '../../components/ui/ModernDatePicker';
import ModernSelect from '../../components/ui/ModernSelect';

const SUGGESTED_CARDS = [
  {
    title: 'Attendance Analysis',
    desc: 'Overall % & volunteers below 50%',
    icon: ClipboardCheck,
    prompt:
      'What is the overall attendance percentage and which volunteers currently have attendance below 50%?'
  },
  {
    title: 'Volunteer Performance',
    desc: 'Roster distribution & engagement gaps',
    icon: Users,
    prompt:
      'Summarize total registrations, active volunteers by unit and department, and highlight volunteers missing recent events.'
  },
  {
    title: 'NSS Unit Comparison',
    desc: 'Compare UNIT 1, 2, 5 & 6 percentages',
    icon: BarChart3,
    prompt: 'Compare attendance percentages across UNIT 1, UNIT 2, UNIT 5, and UNIT 6. Which unit has the highest attendance?'
  },
  {
    title: 'Event Participation',
    desc: 'Conducted vs pending finalization',
    icon: CalendarDays,
    prompt: 'Show event participation summary and list which events have not finalized attendance yet.'
  },
  {
    title: 'OD Application Summary',
    desc: 'Pending, approved & rejected ODs',
    icon: FileCheck2,
    prompt: 'How many OD applications are pending, approved, and rejected across units and events?'
  },
  {
    title: 'Generate Annual Report',
    desc: 'Executive overview across all modules',
    icon: FileText,
    prompt: 'Generate an annual NSS activity summary report covering attendance, events, OD applications, and certificates.'
  }
];

const REPORT_TYPES = [
  { value: 'annual', label: 'Annual NSS Activity Report' },
  { value: 'monthly', label: 'Monthly NSS Activity Report' },
  { value: 'unit', label: 'Unit-Wise Performance Report' },
  { value: 'attendance', label: 'Attendance Report' },
  { value: 'volunteer_participation', label: 'Volunteer Participation Report' },
  { value: 'od', label: 'OD Application Report' },
  { value: 'certificate', label: 'Certificate Report' }
];

const KPI_TONE_STYLES = {
  emerald: 'bg-emerald-50 border-emerald-200 text-[#15803D]',
  amber: 'bg-amber-50 border-amber-200 text-[#D97706]',
  red: 'bg-red-50 border-red-200 text-[#DC2626]',
  navy: 'bg-[#EEF2FF] border-[#C7D2FE] text-[#0F1F5C]',
  neutral: 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
};

function FormattedText({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#172033]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        const clean = line.replace(/^#{1,4}\s*/, '');
        if (/^#{1,4}\s/.test(line) || (/^\*\*.*\*\*$/.test(line) && line.length < 90)) {
          return (
            <div key={idx} className="font-bold text-[#0F1F5C] pt-1">
              {clean.replace(/\*\*/g, '')}
            </div>
          );
        }
        const parts = clean.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {parts.map((part, pIdx) =>
              part.startsWith('**') && part.endsWith('**') ? (
                <strong key={pIdx} className="font-semibold text-[#172033]">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={pIdx}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export default function AiAssistantPage() {
  const toast = useToast();
  const chatEndRef = useRef(null);

  const [statusInfo, setStatusInfo] = useState({
    configured: true,
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    academicYears: [],
    units: ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6']
  });
  const [mode, setMode] = useState('chat'); // 'chat' | 'report'
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConv, setLoadingConv] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [failedPrompt, setFailedPrompt] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [confirmModal, setConfirmModal] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Report Generator State
  const [reportForm, setReportForm] = useState({
    reportType: 'annual',
    academicYear: '',
    unit: '',
    startDate: '',
    endDate: ''
  });
  const [generatedReport, setGeneratedReport] = useState(null);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [exportingFormat, setExportingFormat] = useState('');

  const loadStatusAndHistory = useCallback(async () => {
    try {
      const [statusRes, convRes] = await Promise.all([
        api.get('/admin/ai-assistant/status'),
        api.get('/admin/ai-assistant/conversations')
      ]);
      if (statusRes.data) setStatusInfo(statusRes.data);
      setConversations(convRes.data?.conversations || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to initialize NSS AI Assistant.');
    }
  }, [toast]);

  useEffect(() => {
    loadStatusAndHistory();
  }, [loadStatusAndHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const selectConversation = async (convId) => {
    setLoadingConv(true);
    setFailedPrompt(null);
    setMobileHistoryOpen(false);
    setMode('chat');
    try {
      const res = await api.get(`/admin/ai-assistant/conversations/${convId}`);
      setActiveConvId(convId);
      setMessages(res.data?.messages || []);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load conversation.');
    } finally {
      setLoadingConv(false);
    }
  };

  const startNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
    setFailedPrompt(null);
    setMode('chat');
    setMobileHistoryOpen(false);
  };

  const handleSendMessage = async (textOverride = null) => {
    const promptText = String(textOverride !== null ? textOverride : input).trim();
    if (!promptText || sending) return;

    setFailedPrompt(null);
    if (textOverride === null) setInput('');
    setMode('chat');

    const tempUserId = `temp-user-${Date.now()}`;
    const optimisticUser = {
      id: tempUserId,
      role: 'user',
      content: promptText,
      created_at: new Date().toISOString()
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await api.post('/admin/ai-assistant/chat', {
        conversationId: activeConvId,
        message: promptText
      });
      const { conversation, userMessage, assistantMessage } = res.data;
      setActiveConvId(conversation.id);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserId),
        userMessage,
        assistantMessage
      ]);
      const convRes = await api.get('/admin/ai-assistant/conversations', { background: true });
      setConversations(convRes.data?.conversations || []);
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Unable to reach AI Assistant right now.';
      toast.error(errMsg, 'AI Assistant Error');
      setFailedPrompt({ text: promptText, error: errMsg });
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (msgId, content) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      toast.warning('Copy failed. Select the text manually.');
    }
  };

  const handleRenameSubmit = async (convId) => {
    const clean = renameText.trim();
    if (!clean) return;
    try {
      const res = await api.patch(`/admin/ai-assistant/conversations/${convId}`, { title: clean });
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title: res.data.conversation.title } : c))
      );
      setRenamingId(null);
      toast.success('Conversation renamed.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Rename failed.');
    }
  };

  const requestDeleteConversation = (conv) => {
    setConfirmModal({
      variant: 'danger',
      title: 'Delete Conversation?',
      description: `This permanently deletes "${conv.title}" and all its messages.`,
      confirmLabel: 'Delete',
      action: async () => {
        setConfirmBusy(true);
        try {
          await api.delete(`/admin/ai-assistant/conversations/${conv.id}`);
          setConversations((prev) => prev.filter((c) => c.id !== conv.id));
          if (activeConvId === conv.id) {
            setActiveConvId(null);
            setMessages([]);
          }
          setConfirmModal(null);
          toast.success('Conversation deleted.');
        } catch (err) {
          toast.error(err.response?.data?.error || 'Delete failed.');
        } finally {
          setConfirmBusy(false);
        }
      }
    });
  };

  const requestClearMessages = () => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    setConfirmModal({
      variant: 'warning',
      title: 'Clear Conversation Messages?',
      description: 'This clears all messages inside the current conversation thread.',
      confirmLabel: 'Clear Messages',
      action: async () => {
        setConfirmBusy(true);
        try {
          await api.delete(`/admin/ai-assistant/conversations/${activeConvId}/messages`);
          setMessages([]);
          setConfirmModal(null);
          toast.success('Conversation cleared.');
        } catch (err) {
          toast.error(err.response?.data?.error || 'Failed to clear messages.');
        } finally {
          setConfirmBusy(false);
        }
      }
    });
  };

  const handleGenerateReport = async (e) => {
    e?.preventDefault();
    setGeneratingReport(true);
    try {
      const res = await api.post('/admin/ai-assistant/reports/generate', reportForm);
      setGeneratedReport(res.data?.report || null);
      toast.success('Structured NSS report generated from live records.', 'Report Ready');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to generate report.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleExportReport = async (format) => {
    setExportingFormat(format);
    try {
      const res = await api.post(
        `/admin/ai-assistant/reports/export/${format}`,
        reportForm,
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data], {
        type:
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute(
        'download',
        `NSS_AI_${reportForm.reportType}_Report.${format === 'pdf' ? 'pdf' : 'xlsx'}`
      );
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.response?.data?.error || `Failed to export ${format.toUpperCase()} report.`);
    } finally {
      setExportingFormat('');
    }
  };

  const HistorySidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
          <History className="w-3.5 h-3.5" /> Conversations ({conversations.length})
        </span>
        <button
          type="button"
          onClick={startNewConversation}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" /> New
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#64748B]">
            No conversations yet. Ask a question to begin.
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConvId && mode === 'chat';
            return (
              <div
                key={conv.id}
                className={`group rounded-xl px-3 py-2.5 border transition-colors ${
                  isActive
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    : 'bg-white border-transparent hover:bg-[#F8FAFC] hover:border-[#E2E8F0]'
                }`}
              >
                {renamingId === conv.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(conv.id)}
                      className="flex-1 min-w-0 text-xs px-2 py-1 rounded border border-[#CBD5E1] bg-white text-[#172033]"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameSubmit(conv.id)}
                      className="p-1 text-[#15803D] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="p-1 text-[#64748B] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => selectConversation(conv.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#172033] truncate">
                        {conv.title}
                      </div>
                      <div className="text-[10px] text-[#64748B] tabular-nums mt-0.5">
                        {new Date(conv.updated_at).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(conv.id);
                          setRenameText(conv.title);
                        }}
                        className="p-1 rounded text-[#64748B] hover:text-[#0F1F5C] cursor-pointer"
                        title="Rename"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteConversation(conv)}
                        className="p-1 rounded text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-2xl bg-[#091442] text-white p-5 sm:p-6 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16)] border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6 text-red-300" strokeWidth={1.75} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  NSS AI Assistant
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                    statusInfo.configured
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                      : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      statusInfo.configured ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  {statusInfo.configured
                    ? `Connected · ${statusInfo.provider.toUpperCase()} (${statusInfo.model})`
                    : `AI Key Missing (${statusInfo.provider.toUpperCase()})`}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Your intelligent NSS administrative assistant.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold cursor-pointer"
            >
              <History className="w-3.5 h-3.5" /> History ({conversations.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'chat'
                  ? 'bg-[#991B1B] text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/15'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> AI Chat
            </button>
            <button
              type="button"
              onClick={() => setMode('report')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'report'
                  ? 'bg-[#991B1B] text-white'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/15'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Report Generator
            </button>
            <button
              type="button"
              onClick={startNewConversation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-[#091442] text-xs font-semibold cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" /> New Conversation
            </button>
          </div>
        </div>
      </div>

      {/* API Configuration Notice when AI_API_KEY is not set yet */}
      {!statusInfo.configured && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">AI Provider API Key Not Configured Yet</div>
            <p>
              To enable natural-language chat using a free AI provider (Google Gemini Free Tier or
              Groq Free Tier), add <code className="font-mono font-semibold">AI_PROVIDER=gemini</code>,{' '}
              <code className="font-mono font-semibold">AI_API_KEY=&lt;your_free_key&gt;</code>, and{' '}
              <code className="font-mono font-semibold">AI_MODEL=gemini-3.5-flash-lite</code> to your
              server environment variables (<code className="font-mono">.env</code> / Vercel). The
              structured <strong>Report Generator</strong> tab already works directly from PostgreSQL records.
            </p>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-5 items-start">
        {/* Desktop Conversation History Sidebar */}
        <aside className="hidden lg:block bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] h-[650px] overflow-hidden">
          <HistorySidebarContent />
        </aside>

        {/* Mobile History Drawer */}
        {mobileHistoryOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileHistoryOpen(false)}
            />
            <div className="relative w-80 max-w-full bg-white h-full z-10 shadow-xl">
              <div className="flex justify-end p-2 border-b border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setMobileHistoryOpen(false)}
                  className="p-1.5 text-[#64748B]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <HistorySidebarContent />
            </div>
          </div>
        )}

        {/* MAIN RIGHT PANEL */}
        {mode === 'chat' ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] flex flex-col h-[650px] overflow-hidden">
            {/* Chat Bar */}
            {messages.length > 0 && (
              <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#475569] truncate">
                  {conversations.find((c) => c.id === activeConvId)?.title || 'Active Conversation'}
                </span>
                <button
                  type="button"
                  onClick={requestClearMessages}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Conversation
                </button>
              </div>
            )}

            {/* Chat Feed */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {loadingConv ? (
                <div className="h-full flex items-center justify-center text-sm text-[#64748B] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading conversation...
                </div>
              ) : messages.length === 0 ? (
                <div className="max-w-3xl mx-auto py-4 space-y-6">
                  <div className="text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] mx-auto flex items-center justify-center">
                      <Bot className="w-6 h-6" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#172033]">
                      Hello, Admin! How can I help you manage the NSS programme today?
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B]">
                      Ask questions in plain English — answers are computed directly from live Pondicherry University NSS database records.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {SUGGESTED_CARDS.map((card) => {
                      const Icon = card.icon;
                      return (
                        <button
                          key={card.title}
                          type="button"
                          onClick={() => handleSendMessage(card.prompt)}
                          className="text-left p-4 rounded-2xl border border-[#E2E8F0] hover:border-[#991B1B]/50 hover:bg-[#FEF2F2]/30 bg-[#F8FAFC] transition-colors cursor-pointer space-y-2"
                        >
                          <div className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] text-[#991B1B] flex items-center justify-center">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="font-semibold text-sm text-[#172033]">{card.title}</div>
                          <div className="text-xs text-[#64748B]">{card.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const sd = msg.structured_data || null;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 space-y-3 ${
                          isUser
                            ? 'bg-[#091442] text-white'
                            : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#172033]'
                        }`}
                      >
                        {isUser ? (
                          <div className="text-sm whitespace-pre-wrap">{msg.content}</div>
                        ) : (
                          <>
                            <FormattedText text={msg.content} />

                            {/* Structured KPIs */}
                            {Array.isArray(sd?.kpis) && sd.kpis.length > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                                {sd.kpis.map((kpi) => (
                                  <div
                                    key={kpi.label}
                                    className={`rounded-xl border px-3 py-2 ${
                                      KPI_TONE_STYLES[kpi.tone] || KPI_TONE_STYLES.neutral
                                    }`}
                                  >
                                    <div className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                                      {kpi.label}
                                    </div>
                                    <div className="text-base font-bold font-mono tabular-nums mt-0.5">
                                      {kpi.value}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Inline Recharts Chart */}
                            {sd?.chart?.data?.length > 0 && (
                              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                                <div className="text-xs font-semibold text-[#172033] mb-2">
                                  {sd.chart.title}
                                </div>
                                <div className="h-44">
                                  <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={sd.chart.data}>
                                      <CartesianGrid vertical={false} stroke="#E5E7EB" />
                                      <XAxis dataKey={sd.chart.xKey} tick={{ fontSize: 11 }} />
                                      <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                                      <Tooltip />
                                      <Bar
                                        dataKey={sd.chart.yKey}
                                        name="Attendance %"
                                        fill="#991B1B"
                                        radius={[4, 4, 0, 0]}
                                      />
                                    </BarChart>
                                  </ResponsiveContainer>
                                </div>
                              </div>
                            )}

                            {/* Structured Data Table */}
                            {sd?.table?.rows?.length > 0 && (
                              <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                                <div className="px-3 py-2 border-b border-[#E2E8F0] text-xs font-semibold text-[#0F1F5C] bg-[#F8FAFC]">
                                  {sd.table.title}
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                      <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                                        {sd.table.columns.map((col) => (
                                          <th key={col} className="py-2 px-3 font-semibold whitespace-nowrap">
                                            {col}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E2E8F0]">
                                      {sd.table.rows.slice(0, 15).map((r, rIdx) => (
                                        <tr key={rIdx} className="hover:bg-[#F8FAFC]">
                                          {r.map((cell, cIdx) => (
                                            <td key={cIdx} className="py-2 px-3 whitespace-nowrap">
                                              {cell}
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        <div
                          className={`flex items-center justify-between gap-3 pt-1 text-[10px] ${
                            isUser ? 'text-slate-300' : 'text-[#64748B]'
                          }`}
                        >
                          <span className="tabular-nums">
                            {new Date(msg.created_at).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                              day: '2-digit',
                              month: 'short'
                            })}
                          </span>
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 hover:text-[#172033] cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#15803D]" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 text-xs text-[#64748B] flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#991B1B]" />
                    Querying NSS records and synthesizing response...
                  </div>
                </div>
              )}

              {failedPrompt && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#DC2626]">
                  <span>{failedPrompt.error}</span>
                  <button
                    type="button"
                    onClick={() => handleSendMessage(failedPrompt.text)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#DC2626] text-white font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Prompt Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="p-3.5 sm:p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder="Ask about attendance %, unit comparisons, OD pending count, or reports..."
                className="flex-1 h-11 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm text-[#172033] placeholder-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#991B1B]/15 focus:border-[#991B1B]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="h-11 px-4 sm:px-5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>
        ) : (
          /* REPORT GENERATOR MODE */
          <div className="space-y-5">
            <form
              onSubmit={handleGenerateReport}
              className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#172033]">
                    AI Administrative Report Generator
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Every numerical metric is calculated directly from live PostgreSQL records and exportable to PDF or Excel.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <ModernSelect
                  label="Report Type"
                  value={reportForm.reportType}
                  onChange={(e) => setReportForm((p) => ({ ...p, reportType: e.target.value }))}
                  options={REPORT_TYPES}
                />

                <ModernSelect
                  label="Academic Year"
                  value={reportForm.academicYear}
                  onChange={(e) => setReportForm((p) => ({ ...p, academicYear: e.target.value }))}
                  options={[
                    { value: '', label: 'All Academic Years' },
                    ...(statusInfo.academicYears || []).map((ay) => ({
                      value: ay,
                      label: `Academic Year ${ay}`
                    }))
                  ]}
                />

                <ModernSelect
                  label="NSS Unit"
                  value={reportForm.unit}
                  onChange={(e) => setReportForm((p) => ({ ...p, unit: e.target.value }))}
                  options={[
                    { value: '', label: 'All NSS Units' },
                    ...(statusInfo.units || []).map((u) => ({ value: u, label: u }))
                  ]}
                />

                <ModernDatePicker
                  id="ai_rep_start"
                  name="startDate"
                  label="From Date (Optional)"
                  minDate="2020-01-01"
                  value={reportForm.startDate}
                  onChange={(e) => setReportForm((p) => ({ ...p, startDate: e.target.value }))}
                />

                <ModernDatePicker
                  id="ai_rep_end"
                  name="endDate"
                  label="To Date (Optional)"
                  minDate="2020-01-01"
                  value={reportForm.endDate}
                  onChange={(e) => setReportForm((p) => ({ ...p, endDate: e.target.value }))}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExportReport('pdf')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#172033] cursor-pointer"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#991B1B]" />
                  )}
                  Export PDF
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExportReport('excel')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#172033] cursor-pointer"
                >
                  {exportingFormat === 'excel' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#15803D]" />
                  )}
                  Export Excel
                </button>
                <button
                  type="submit"
                  disabled={generatingReport}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {generatingReport && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {generatingReport ? 'Generating...' : 'Generate Report'}
                </button>
              </div>
            </form>

            {generatedReport ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)] p-5 sm:p-6 space-y-5">
                <div className="border-b border-[#E2E8F0] pb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#172033]">{generatedReport.title}</h3>
                    <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                      Generated {new Date(generatedReport.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#0F1F5C] text-xs font-semibold">
                    {generatedReport.aiNarrativeGenerated ? 'AI Executive Summary' : 'Database Verified Summary'}
                  </span>
                </div>

                {/* Report KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {(generatedReport.kpis || []).map((kpi) => (
                    <div
                      key={kpi.label}
                      className={`rounded-xl border p-3 ${
                        KPI_TONE_STYLES[kpi.tone] || KPI_TONE_STYLES.neutral
                      }`}
                    >
                      <div className="text-[11px] font-semibold opacity-80">{kpi.label}</div>
                      <div className="text-xl font-bold font-mono tabular-nums mt-1">{kpi.value}</div>
                    </div>
                  ))}
                </div>

                {/* Narrative */}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                  <FormattedText text={generatedReport.narrative} />
                </div>

                {/* Data Sections */}
                {(generatedReport.sections || []).map((sec) => (
                  <div key={sec.heading} className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold text-[#0F1F5C]">
                      {sec.heading} ({sec.rows.length})
                    </div>
                    {sec.rows.length === 0 ? (
                      <div className="p-4 text-xs text-[#64748B]">No matching records found.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                              {sec.columns.map((c) => (
                                <th key={c} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {sec.rows.map((r, rIdx) => (
                              <tr key={rIdx} className="hover:bg-[#F8FAFC]">
                                {r.map((cell, cIdx) => (
                                  <td key={cIdx} className="py-2 px-3 whitespace-nowrap">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                <EmptyState
                  icon={Award}
                  title="Select Parameters & Generate Report"
                  description="Choose a report type, academic year, and unit above to generate live statistics with PDF and Excel export."
                />
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmationModal
        open={Boolean(confirmModal)}
        onClose={() => !confirmBusy && setConfirmModal(null)}
        onConfirm={() => confirmModal?.action?.()}
        loading={confirmBusy}
        variant={confirmModal?.variant || 'danger'}
        title={confirmModal?.title || ''}
        description={confirmModal?.description || ''}
        confirmLabel={confirmModal?.confirmLabel || 'Confirm'}
      />
    </div>
  );
}
