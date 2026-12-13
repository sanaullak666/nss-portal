const aiAssistantService = require('../services/aiAssistantService');
const { getProviderStatus } = require('../services/aiProvider');
const AttendanceReportModel = require('../models/attendanceReportModel');
const {
  parsePositiveId,
  validateChatPayload,
  validateTitlePayload,
  validateReportPayload
} = require('../validators/aiAssistantValidator');
const {
  generateAiReportPdfBuffer,
  exportAiReportToExcel
} = require('../utils/aiReportExporter');

exports.getStatus = async (req, res) => {
  try {
    const providerStatus = getProviderStatus();
    const reportMeta = await AttendanceReportModel.buildReport({});
    return res.json({
      success: true,
      ...providerStatus,
      academicYears: reportMeta.filterOptions?.academicYears || [],
      units: reportMeta.filterOptions?.units || ['UNIT 1', 'UNIT 2', 'UNIT 5', 'UNIT 6']
    });
  } catch (err) {
    console.error('AI Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load AI assistant status.' });
  }
};

exports.listConversations = async (req, res) => {
  try {
    const conversations = await aiAssistantService.listConversations(req.user.id);
    return res.json({ success: true, conversations });
  } catch (err) {
    console.error('List AI Conversations Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load conversation history.' });
  }
};

exports.createConversation = async (req, res) => {
  try {
    const title = req.body?.title ? String(req.body.title).trim().slice(0, 180) : 'New NSS Conversation';
    const conversation = await aiAssistantService.createConversation(req.user.id, title);
    return res.status(201).json({ success: true, conversation });
  } catch (err) {
    console.error('Create AI Conversation Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to start new conversation.' });
  }
};

exports.getConversation = async (req, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
  }
  try {
    const result = await aiAssistantService.getConversationWithMessages(convId, req.user.id);
    if (!result) {
      return res.status(404).json({ success: false, error: 'Conversation not found.' });
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('Get AI Conversation Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load conversation.' });
  }
};

exports.renameConversation = async (req, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
  }
  const check = validateTitlePayload(req.body);
  if (!check.ok) {
    return res.status(400).json({ success: false, error: check.error });
  }
  try {
    const updated = await aiAssistantService.renameConversation(convId, req.user.id, check.title);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Conversation not found.' });
    }
    return res.json({ success: true, conversation: updated });
  } catch (err) {
    console.error('Rename AI Conversation Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to rename conversation.' });
  }
};

exports.deleteConversation = async (req, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
  }
  try {
    const deleted = await aiAssistantService.deleteConversation(convId, req.user.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Conversation not found.' });
    }
    return res.json({ success: true, message: 'Conversation deleted.' });
  } catch (err) {
    console.error('Delete AI Conversation Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete conversation.' });
  }
};

exports.clearConversation = async (req, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
  }
  try {
    const conv = await aiAssistantService.clearConversationMessages(convId, req.user.id);
    if (!conv) {
      return res.status(404).json({ success: false, error: 'Conversation not found.' });
    }
    return res.json({ success: true, message: 'Conversation cleared.' });
  } catch (err) {
    console.error('Clear AI Conversation Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to clear conversation.' });
  }
};

exports.chat = async (req, res) => {
  const check = validateChatPayload(req.body);
  if (!check.ok) {
    return res.status(400).json({ success: false, error: check.error });
  }
  try {
    const result = await aiAssistantService.processAdminChat({
      adminUser: req.user,
      conversationId: check.conversationId,
      message: check.message
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('AI Chat Error:', err);
    return res.status(err.status || 500).json({
      success: false,
      code: err.code || 'AI_CHAT_ERROR',
      error: err.message || 'Failed to generate AI response.'
    });
  }
};

exports.generateReport = async (req, res) => {
  const check = validateReportPayload(req.body);
  if (!check.ok) {
    return res.status(400).json({ success: false, error: check.error });
  }
  try {
    const report = await aiAssistantService.generateAdminReport({
      adminUser: req.user,
      ...check
    });
    return res.json({ success: true, report });
  } catch (err) {
    console.error('Generate AI Report Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate report.' });
  }
};

exports.exportReportPdf = async (req, res) => {
  const check = validateReportPayload(req.body);
  if (!check.ok) {
    return res.status(400).json({ success: false, error: check.error });
  }
  try {
    const report = await aiAssistantService.generateAdminReport({
      adminUser: req.user,
      ...check
    });
    const pdfBuffer = await generateAiReportPdfBuffer(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="NSS_AI_${check.reportType}_Report.pdf"`
    );
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Export AI Report PDF Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export report PDF.' });
  }
};

exports.exportReportExcel = async (req, res) => {
  const check = validateReportPayload(req.body);
  if (!check.ok) {
    return res.status(400).json({ success: false, error: check.error });
  }
  try {
    const report = await aiAssistantService.generateAdminReport({
      adminUser: req.user,
      ...check
    });
    return await exportAiReportToExcel(report, res);
  } catch (err) {
    console.error('Export AI Report Excel Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export report Excel.' });
  }
};
