const assert = require('assert');
const db = require('../config/database');
const { requireRole } = require('../middleware/authMiddleware');
const {
  TOOL_DECLARATIONS,
  executeTool
} = require('../services/aiAssistantTools');
const aiAssistantService = require('../services/aiAssistantService');
const {
  validateChatPayload,
  validateReportPayload
} = require('../validators/aiAssistantValidator');
const { generateAiReportPdfBuffer } = require('../utils/aiReportExporter');

function mockRes() {
  const out = { statusCode: 200, body: null };
  return {
    status(code) {
      out.statusCode = code;
      return this;
    },
    json(payload) {
      out.body = payload;
      return this;
    },
    get result() {
      return out;
    }
  };
}

async function runTests() {
  console.log('1. Testing validators and Admin-only RBAC guard...');

  assert.strictEqual(validateChatPayload({ message: '   ' }).ok, false);
  assert.strictEqual(validateChatPayload({ message: 'Overall attendance?' }).ok, true);
  assert.strictEqual(validateReportPayload({ reportType: 'invalid_type' }).ok, false);
  assert.strictEqual(
    validateReportPayload({ reportType: 'annual', startDate: '2026-05-10', endDate: '2026-05-01' }).ok,
    false
  );
  assert.strictEqual(
    validateReportPayload({ reportType: 'annual', academicYear: '2026-27', unit: 'UNIT 1' }).ok,
    true
  );

  // RBAC check: coordinator and volunteer MUST receive HTTP 403
  const adminGuard = requireRole('admin');
  for (const forbiddenRole of ['coordinator', 'volunteer']) {
    const res = mockRes();
    let nextCalled = false;
    adminGuard(
      { user: { id: 999, role: forbiddenRole }, path: '/api/admin/ai-assistant/chat' },
      res,
      () => {
        nextCalled = true;
      }
    );
    assert.strictEqual(nextCalled, false, `${forbiddenRole} must NOT pass admin guard`);
    assert.strictEqual(res.result.statusCode, 403, `${forbiddenRole} must receive 403`);
  }

  // Admin role MUST pass guard
  const okRes = mockRes();
  let adminNext = false;
  adminGuard({ user: { id: 1, role: 'admin' }, path: '/api/admin/ai-assistant/chat' }, okRes, () => {
    adminNext = true;
  });
  assert.strictEqual(adminNext, true, 'admin must pass admin-only guard');

  console.log('2. Testing all read-only AI tools against live PostgreSQL...');

  assert.strictEqual(TOOL_DECLARATIONS.length, 6);
  for (const toolName of [
    'get_attendance_intelligence',
    'get_volunteer_intelligence',
    'get_event_intelligence',
    'get_od_intelligence',
    'get_certificate_intelligence',
    'build_structured_report'
  ]) {
    const res = await executeTool(toolName, {});
    assert(res && res.toolData && res.uiBlock, `${toolName} must return toolData & uiBlock`);
    const serialized = JSON.stringify(res.toolData).toLowerCase();
    assert(!serialized.includes('aadhaar'), `${toolName} must never expose Aadhaar data`);
    assert(!serialized.includes('password_hash'), `${toolName} must never expose password hashes`);
    assert(!serialized.includes('qr_secret'), `${toolName} must never expose QR secrets`);
  }

  console.log('3. Testing report generation, PDF buffer, and missing-key handling...');

  const [admins] = await db.query(
    "SELECT id, name, email, username FROM users WHERE role = 'admin' AND status = 'active' LIMIT 1"
  );
  assert(admins.length > 0, 'Active admin required');
  const adminUser = admins[0];

  const report = await aiAssistantService.generateAdminReport({
    adminUser,
    reportType: 'annual',
    academicYear: '',
    unit: '',
    startDate: '',
    endDate: ''
  });
  assert(report.title && Array.isArray(report.kpis) && Array.isArray(report.sections));
  const pdfBuf = await generateAiReportPdfBuffer(report);
  assert(Buffer.isBuffer(pdfBuf) && pdfBuf.subarray(0, 4).toString('utf8') === '%PDF', 'Valid PDF buffer expected');

  // Verify missing AI_API_KEY fails cleanly with 503 AI_NOT_CONFIGURED (unless configured)
  const prevKey = process.env.AI_API_KEY;
  const prevGem = process.env.GEMINI_API_KEY;
  delete process.env.AI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  let caughtMissing = null;
  try {
    await aiAssistantService.processAdminChat({
      adminUser,
      conversationId: null,
      message: 'What is overall attendance?'
    });
  } catch (err) {
    caughtMissing = err;
  }
  if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  if (prevGem !== undefined) process.env.GEMINI_API_KEY = prevGem;
  assert(caughtMissing && caughtMissing.status === 503 && caughtMissing.code === 'AI_NOT_CONFIGURED');

  console.log('4. Testing conversation persistence & owner isolation...');
  const conv = await aiAssistantService.createConversation(adminUser.id, '__TEST_AI_CONV__');
  try {
    const renamed = await aiAssistantService.renameConversation(conv.id, adminUser.id, '__TEST_AI_RENAMED__');
    assert.strictEqual(renamed.title, '__TEST_AI_RENAMED__');

    // Another user cannot access or rename it
    const otherAccess = await aiAssistantService.getConversationWithMessages(conv.id, adminUser.id + 99999);
    assert.strictEqual(otherAccess, null, 'Other user ID must not access admin conversation');

    await aiAssistantService.clearConversationMessages(conv.id, adminUser.id);
    const deleted = await aiAssistantService.deleteConversation(conv.id, adminUser.id);
    assert.strictEqual(deleted, true);
  } finally {
    await db.query('DELETE FROM ai_conversations WHERE id = ?', [conv.id]);
    await db.query("DELETE FROM audit_logs WHERE action LIKE 'AI_ASSISTANT%' AND details LIKE '%annual%' AND created_at > NOW() - INTERVAL '5 minutes'");
    await db.pool.end();
  }

  console.log('ALL NSS AI ASSISTANT TESTS PASSED SUCCESSFULLY!');
}

runTests().catch(async (err) => {
  console.error('AI ASSISTANT TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch (e) {}
  process.exit(1);
});
