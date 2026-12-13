const db = require('../config/database');
const {
  AiConfigError,
  generateCompletion,
  getProviderStatus
} = require('./aiProvider');
const {
  TOOL_DECLARATIONS,
  executeTool,
  buildStructuredReport
} = require('./aiAssistantTools');
const { logAudit } = require('../utils/auditLogger');

const SYSTEM_PROMPT = `You are the official **NSS AI Assistant** for Pondicherry University's National Service Scheme (NSS) Admin Portal.
STRICT RULES:
1. You ONLY answer questions using real data retrieved by calling the provided read-only backend tools. NEVER invent, guess, or estimate numbers.
2. Attendance percentages are ALWAYS calculated from finalized eligible event counts: (Attended Events / Finalized Eligible Events) * 100 — NEVER from credit hours. Unmarked/open events do not count as absences.
3. You are READ-ONLY. Never claim to have modified, approved, rejected, or deleted any record.
4. Keep responses concise, structured with bullet points and clear insights, and cite exact numbers returned by tools. Do NOT leak sensitive fields (no Aadhaar, passwords, OTPs, tokens).
5. If a metric has 0 finalized events, state "No attendance data yet" cleanly.`;

async function listConversations(adminUserId) {
  const [rows] = await db.query(
    `SELECT c.id, c.title, c.created_at, c.updated_at,
            (SELECT COUNT(*)::int FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
     FROM ai_conversations c
     WHERE c.admin_user_id = ?
     ORDER BY c.updated_at DESC, c.id DESC
     LIMIT 50`,
    [adminUserId]
  );
  return rows;
}

async function createConversation(adminUserId, title = 'New NSS Conversation') {
  const [ins] = await db.query(
    'INSERT INTO ai_conversations (admin_user_id, title) VALUES (?, ?)',
    [adminUserId, title.slice(0, 180)]
  );
  const [rows] = await db.query('SELECT * FROM ai_conversations WHERE id = ? LIMIT 1', [ins.insertId]);
  return rows[0];
}

async function getOwnedConversation(conversationId, adminUserId) {
  const [rows] = await db.query(
    'SELECT * FROM ai_conversations WHERE id = ? AND admin_user_id = ? LIMIT 1',
    [conversationId, adminUserId]
  );
  return rows[0] || null;
}

async function getConversationWithMessages(conversationId, adminUserId) {
  const conv = await getOwnedConversation(conversationId, adminUserId);
  if (!conv) return null;
  const [messages] = await db.query(
    `SELECT id, conversation_id, role, content, structured_data, tools_used, created_at
     FROM ai_messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC, id ASC`,
    [conv.id]
  );
  return { conversation: conv, messages };
}

async function renameConversation(conversationId, adminUserId, title) {
  const conv = await getOwnedConversation(conversationId, adminUserId);
  if (!conv) return null;
  await db.query(
    'UPDATE ai_conversations SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [title.slice(0, 180), conv.id]
  );
  const [rows] = await db.query('SELECT * FROM ai_conversations WHERE id = ? LIMIT 1', [conv.id]);
  return rows[0];
}

async function deleteConversation(conversationId, adminUserId) {
  const [res] = await db.query(
    'DELETE FROM ai_conversations WHERE id = ? AND admin_user_id = ?',
    [conversationId, adminUserId]
  );
  return (res.affectedRows || 0) > 0;
}

async function clearConversationMessages(conversationId, adminUserId) {
  const conv = await getOwnedConversation(conversationId, adminUserId);
  if (!conv) return null;
  await db.query('DELETE FROM ai_messages WHERE conversation_id = ?', [conv.id]);
  await db.query('UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [conv.id]);
  return conv;
}

function inferFallbackTools(message) {
  const q = message.toLowerCase();
  const picked = [];
  if (q.includes('od') || q.includes('on-duty') || q.includes('on duty')) {
    picked.push({ name: 'get_od_intelligence', args: {} });
  }
  if (q.includes('certif')) {
    picked.push({ name: 'get_certificate_intelligence', args: {} });
  }
  if (q.includes('event') || q.includes('upcoming') || q.includes('finaliz')) {
    picked.push({
      name: 'get_event_intelligence',
      args: q.includes('not finaliz') || q.includes('unfinaliz') || q.includes('incomplete') ? { status: 'unfinalized' } : {}
    });
  }
  if (q.includes('volunteer') || q.includes('depart') || q.includes('inactive') || q.includes('participat')) {
    picked.push({
      name: 'get_volunteer_intelligence',
      args: q.includes('recent') || q.includes('not participat') ? { focus: 'inactive_recent' } : {}
    });
  }
  if (q.includes('report') || q.includes('annual')) {
    picked.push({ name: 'build_structured_report', args: { reportType: q.includes('monthly') ? 'monthly' : 'annual' } });
  }
  if (picked.length === 0 || q.includes('attend') || q.includes('unit') || q.includes('%') || q.includes('percent')) {
    const belowMatch = q.match(/below\s+(\d{1,3})\s*%?/);
    picked.unshift({
      name: 'get_attendance_intelligence',
      args: belowMatch ? { belowPercentage: Number(belowMatch[1]) } : {}
    });
  }
  return picked.slice(0, 3);
}

async function processAdminChat({ adminUser, conversationId, message }) {
  const status = getProviderStatus();
  if (!status.configured) {
    throw new AiConfigError(
      `AI_API_KEY is not configured. Add a free API key (${status.provider.toUpperCase()}) in server environment variables.`
    );
  }

  let conv = conversationId ? await getOwnedConversation(conversationId, adminUser.id) : null;
  if (conversationId && !conv) {
    const err = new Error('Conversation not found.');
    err.status = 404;
    throw err;
  }

  if (!conv) {
    const autoTitle = message.length > 52 ? `${message.slice(0, 50).trim()}...` : message;
    conv = await createConversation(adminUser.id, autoTitle);
  }

  // Load recent turn context before inserting current message
  const [prevMsgs] = await db.query(
    `SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY created_at DESC, id DESC LIMIT 8`,
    [conv.id]
  );
  const history = prevMsgs.reverse().map((m) => ({ role: m.role, content: m.content }));

  // Step 1: Ask configured LLM which tools to invoke (with native function calling)
  const firstTurn = await generateCompletion({
    systemPrompt: SYSTEM_PROMPT,
    messages: [...history, { role: 'user', content: message }],
    toolDeclarations: TOOL_DECLARATIONS
  });

  const requestedTools =
    firstTurn.toolCalls && firstTurn.toolCalls.length > 0
      ? firstTurn.toolCalls.slice(0, 3)
      : inferFallbackTools(message);

  // Step 2: Execute predefined read-only PostgreSQL tools sequentially (DB_POOL_MAX=1 safe)
  const executedResults = [];
  const toolsUsed = [];
  let combinedUi = { kpis: [], table: null, chart: null };

  for (const tc of requestedTools) {
    const outcome = await executeTool(tc.name, tc.args || {});
    toolsUsed.push(tc.name);
    executedResults.push({ tool: tc.name, args: tc.args || {}, data: outcome.toolData });

    if (outcome.uiBlock) {
      if (!combinedUi.kpis.length && outcome.uiBlock.kpis?.length) {
        combinedUi.kpis = outcome.uiBlock.kpis;
      }
      if (!combinedUi.table && outcome.uiBlock.table) {
        combinedUi.table = outcome.uiBlock.table;
      }
      if (!combinedUi.chart && outcome.uiBlock.chart) {
        combinedUi.chart = outcome.uiBlock.chart;
      }
    }
  }

  // Step 3: Grounded natural-language synthesis strictly from DB tool results
  let assistantText = '';
  const groundedTurn = await generateCompletion({
    systemPrompt: `${SYSTEM_PROMPT}\nYou MUST base your answer exclusively on the verified database JSON below. Include clear headings, key stats, and one short actionable "AI Insight" takeaway.`,
    messages: [
      ...history,
      {
        role: 'user',
        content: `Admin Question: ${message}\n\nVerified Database Results:\n${JSON.stringify(
          executedResults,
          null,
          2
        )}`
      }
    ],
    toolDeclarations: []
  });

  assistantText = groundedTurn.text || firstTurn.text || 'Here is the verified database summary requested.';

  // Step 4: Persist user + assistant turns cleanly
  const [uIns] = await db.query(
    `INSERT INTO ai_messages (conversation_id, role, content) VALUES (?, 'user', ?)`,
    [conv.id, message]
  );
  const [aIns] = await db.query(
    `INSERT INTO ai_messages (conversation_id, role, content, structured_data, tools_used)
     VALUES (?, 'assistant', ?, ?, ?)`,
    [conv.id, assistantText, JSON.stringify(combinedUi), toolsUsed]
  );

  await db.query('UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [conv.id]);

  const [[userMsgRow], [assistantMsgRow]] = await Promise.all([
    db.query('SELECT * FROM ai_messages WHERE id = ?', [uIns.insertId]).then((r) => r[0]),
    db.query('SELECT * FROM ai_messages WHERE id = ?', [aIns.insertId]).then((r) => r[0])
  ]);

  await logAudit(
    'AI_ASSISTANT_QUERY',
    adminUser.username || adminUser.email,
    `Admin AI query in conversation #${conv.id} using [${toolsUsed.join(', ')}]`
  );

  return {
    conversation: conv,
    userMessage: userMsgRow,
    assistantMessage: assistantMsgRow
  };
}

async function generateAdminReport({ adminUser, reportType, academicYear, unit, startDate, endDate }) {
  const { toolData } = await buildStructuredReport({
    reportType,
    academicYear,
    unit,
    startDate,
    endDate
  });

  let narrative = '';
  let aiNarrativeGenerated = false;
  const status = getProviderStatus();

  if (status.configured) {
    try {
      const resp = await generateCompletion({
        systemPrompt: `${SYSTEM_PROMPT}\nWrite an executive administrative report narrative (2 concise paragraphs + 3 bullet observations) summarizing the exact figures in the verified report payload below. Do NOT change any numbers.`,
        messages: [
          {
            role: 'user',
            content: `Generate executive summary narrative for ${toolData.title}:\n${JSON.stringify(
              {
                filters: toolData.filters,
                summaryMetrics: toolData.summaryMetrics,
                sections: toolData.sections.map((s) => ({
                  heading: s.heading,
                  rowCount: s.rows.length,
                  sampleRows: s.rows.slice(0, 8)
                }))
              },
              null,
              2
            )}`
          }
        ],
        toolDeclarations: []
      });
      if (resp.text) {
        narrative = resp.text;
        aiNarrativeGenerated = true;
      }
    } catch {
      narrative = '';
    }
  }

  if (!narrative) {
    const att = toolData.summaryMetrics.attendance;
    narrative = `Verified database figures for ${toolData.title}: ${att.totalVolunteers} active volunteers across ${att.totalEventsConducted} conducted events, recording ${att.totalAttendedInstances} attended and ${att.totalMissedInstances} missed finalized instances (${
      att.hasAttendanceData ? `${att.overallAttendancePercentage}% overall attendance` : 'no finalized attendance data yet'
    }). Configure AI_API_KEY in server environment variables to append AI-written executive commentary.`;
  }

  await logAudit(
    'AI_ASSISTANT_REPORT',
    adminUser.username || adminUser.email,
    `Generated ${reportType} report (${unit || 'All Units'}, ${academicYear || 'All Years'})`
  );

  return {
    ...toolData,
    narrative,
    aiNarrativeGenerated,
    generatedAt: new Date().toISOString()
  };
}

module.exports = {
  listConversations,
  createConversation,
  getConversationWithMessages,
  renameConversation,
  deleteConversation,
  clearConversationMessages,
  processAdminChat,
  generateAdminReport
};
