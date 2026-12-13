const { UNITS } = require('../config/constants');

const VALID_REPORT_TYPES = [
  'annual',
  'monthly',
  'unit',
  'attendance',
  'volunteer_participation',
  'od',
  'certificate'
];

function sanitizeText(str, maxLen = 2000) {
  if (typeof str !== 'string') return '';
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function parsePositiveId(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function validateChatPayload(body) {
  const message = sanitizeText(body?.message, 1500);
  if (!message) {
    return { ok: false, error: 'Please enter a question for the NSS AI Assistant.' };
  }
  let conversationId = null;
  if (body?.conversationId !== undefined && body?.conversationId !== null && body?.conversationId !== '') {
    conversationId = parsePositiveId(body.conversationId);
    if (!conversationId) {
      return { ok: false, error: 'Invalid conversation ID.' };
    }
  }
  return { ok: true, message, conversationId };
}

function validateTitlePayload(body) {
  const title = sanitizeText(body?.title, 180);
  if (!title) {
    return { ok: false, error: 'Conversation title cannot be empty.' };
  }
  return { ok: true, title };
}

function validateReportPayload(body) {
  const reportType = sanitizeText(body?.reportType || 'annual', 40).toLowerCase();
  if (!VALID_REPORT_TYPES.includes(reportType)) {
    return { ok: false, error: 'Invalid report type selected.' };
  }

  const academicYear = sanitizeText(body?.academicYear || '', 20);
  if (academicYear && !/^\d{4}-\d{2}$/.test(academicYear)) {
    return { ok: false, error: 'Academic year must be formatted like YYYY-YY (e.g. 2026-27).' };
  }

  const unit = sanitizeText(body?.unit || '', 20);
  if (unit && unit !== 'ALL' && !UNITS.includes(unit)) {
    return { ok: false, error: 'Invalid NSS unit filter.' };
  }

  const startDate = sanitizeText(body?.startDate || '', 10);
  const endDate = sanitizeText(body?.endDate || '', 10);
  if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return { ok: false, error: 'Start date must be YYYY-MM-DD.' };
  }
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, error: 'End date must be YYYY-MM-DD.' };
  }
  if (startDate && endDate && endDate < startDate) {
    return { ok: false, error: 'End date cannot be earlier than start date.' };
  }

  return {
    ok: true,
    reportType,
    academicYear,
    unit: unit === 'ALL' ? '' : unit,
    startDate,
    endDate
  };
}

module.exports = {
  VALID_REPORT_TYPES,
  sanitizeText,
  parsePositiveId,
  validateChatPayload,
  validateTitlePayload,
  validateReportPayload
};
