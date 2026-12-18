const db = require('../config/database');
const NotificationModel = require('../models/notificationModel');
const VolunteerModel = require('../models/volunteerModel');
const RegistrationModel = require('../models/registrationModel');
const EventModel = require('../models/eventModel');
const AttendanceReportModel = require('../models/attendanceReportModel');
const { generateRegistrationPDFBuffer } = require('../utils/pdfGenerator');
const {
  generateCertificatePdfForUser,
  getRequiredAttendancePct
} = require('../controllers/certificatesController');
const { computeWindowState, formatIstParts } = require('../utils/odHelper');
const {
  verifyTelegramLinkToken,
  escapeHtml,
  sendTelegramMessage,
  sendTelegramDocument,
  answerCallbackQuery,
  sendChatAction
} = require('../utils/telegramService');

function roleDashboardPath(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'coordinator') return '/coordinator/dashboard';
  return '/volunteer/dashboard';
}

function formatDateShort(val) {
  if (!val) return '';
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function quickMenuButtons(role) {
  if (role === 'admin' || role === 'coordinator') {
    return [
      [
        { text: 'Attendance Report', callback_data: 'cmd_attendance' },
        { text: 'Live Summary', callback_data: 'cmd_report' }
      ],
      [
        { text: 'OD Status', callback_data: 'cmd_od' },
        { text: 'Events', callback_data: 'cmd_events' }
      ]
    ];
  }
  return [
    [
      { text: 'My Attendance', callback_data: 'cmd_attendance' },
      { text: 'My Certificates', callback_data: 'cmd_certificates' }
    ],
    [
      { text: 'OD Status', callback_data: 'cmd_od' },
      { text: 'Events', callback_data: 'cmd_events' },
      { text: 'Reg. Slip PDF', callback_data: 'cmd_slip' }
    ]
  ];
}

async function handleHelp(chatId, user) {
  const isStaff = user.role === 'admin' || user.role === 'coordinator';
  const lines = [
    `<b>Pondicherry University NSS Bot</b>`,
    `Signed in as <b>${escapeHtml(user.name)}</b> (${escapeHtml(user.role)})`,
    '',
    '<b>Available Commands:</b>',
    '• /attendance — Live percentage attendance stats',
    '• /events — Open & upcoming NSS events',
    '• /od — On-Duty (OD) windows & status',
    isStaff
      ? '• /report — Live unit / university summary'
      : '• /certificates — Download your issued Certificate PDFs',
    !isStaff ? '• /slip — Download your NSS Registration Slip PDF' : null,
    '• /stop — Disconnect Telegram notifications'
  ].filter(Boolean);

  await sendTelegramMessage(chatId, lines.join('\n'), {
    callbackButtons: quickMenuButtons(user.role),
    buttonText: 'Open NSS PU Portal',
    buttonUrl: roleDashboardPath(user.role)
  });
}

async function handleAttendanceCommand(chatId, user) {
  if (user.role === 'volunteer') {
    const volunteer = await VolunteerModel.findByUserId(user.id);
    if (!volunteer) {
      await sendTelegramMessage(chatId, 'No active volunteer profile found for this account.');
      return;
    }
    const [requiredPct, report] = await Promise.all([
      getRequiredAttendancePct(),
      AttendanceReportModel.buildReport({ singleVolunteerScopeId: volunteer.id })
    ]);
    const stats = report.volunteerReports?.[0] || {
      totalEvents: 0,
      attendedEvents: 0,
      missedEvents: 0,
      attendancePercentage: 0,
      hasAttendanceData: false
    };
    const pct = stats.hasAttendanceData ? stats.attendancePercentage : 0;
    const statusLine = !stats.hasAttendanceData
      ? 'No finalized event attendance recorded yet.'
      : pct >= requiredPct
      ? `Meets the ${requiredPct}% completion requirement.`
      : `${Math.max(0, +(requiredPct - pct).toFixed(1))}% away from the ${requiredPct}% requirement.`;

    const html = [
      '<b>My NSS Attendance Summary</b>',
      `Unit: <b>${escapeHtml(volunteer.unit_number || 'N/A')}</b>`,
      '',
      `• Overall Attendance: <b>${pct}%</b>`,
      `• Events Attended: <b>${stats.attendedEvents}</b>`,
      `• Events Missed: <b>${stats.missedEvents}</b>`,
      `• Total Eligible Events: <b>${stats.totalEvents}</b>`,
      '',
      `<i>${escapeHtml(statusLine)}</i>`
    ].join('\n');

    await sendTelegramMessage(chatId, html, {
      buttonText: 'Open Attendance Page',
      buttonUrl: '/volunteer/attendance'
    });
    return;
  }

  const scopedUnit = user.role === 'coordinator' ? user.unit_number : '';
  const report = await AttendanceReportModel.buildReport({ scopedUnit });
  const ov = report.overallSummary || {};
  const lines = [
    `<b>NSS Attendance Overview${scopedUnit ? ` (${escapeHtml(scopedUnit)})` : ' (University-Wide)'}</b>`,
    '',
    `• Overall Attendance: <b>${ov.overallAttendancePercentage ?? 0}%</b>`,
    `• Active Volunteers: <b>${ov.totalVolunteers ?? 0}</b>`,
    `• Events Counted: <b>${ov.totalEvents ?? 0}</b>`,
    `• Attended / Missed Instances: <b>${ov.attendedCount ?? 0}</b> / <b>${ov.missedCount ?? 0}</b>`
  ];

  if (!scopedUnit && Array.isArray(report.unitComparisons) && report.unitComparisons.length > 0) {
    lines.push('', '<b>Unit Breakdown:</b>');
    for (const u of report.unitComparisons) {
      lines.push(`• ${escapeHtml(u.unit_number)}: <b>${u.attendancePercentage}%</b> (${u.totalVolunteers} vols)`);
    }
  }

  await sendTelegramMessage(chatId, lines.join('\n'), {
    buttonText: 'Open Attendance Report',
    buttonUrl: user.role === 'admin' ? '/admin/analytics' : '/coordinator/analytics'
  });
}

async function handleCertificatesCommand(chatId, user) {
  if (user.role !== 'volunteer') {
    const unitWhere = user.role === 'coordinator' ? 'WHERE v.unit_number = ?' : '';
    const params = user.role === 'coordinator' ? [user.unit_number] : [];
    const [rows] = await db.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE c.type = 'completion')::int AS completion_cnt,
              COUNT(*) FILTER (WHERE c.type = 'event')::int AS event_cnt
       FROM certificates c
       JOIN volunteers v ON v.id = c.volunteer_id
       ${unitWhere}`,
      params
    );
    const stats = rows[0] || { total: 0, completion_cnt: 0, event_cnt: 0 };
    await sendTelegramMessage(
      chatId,
      `<b>NSS Certificates${user.role === 'coordinator' ? ` (${escapeHtml(user.unit_number)})` : ''}</b>\n\n• Total Issued: <b>${stats.total}</b>\n• Completion: <b>${stats.completion_cnt}</b>\n• Event: <b>${stats.event_cnt}</b>`,
      {
        buttonText: 'Manage Certificates',
        buttonUrl: user.role === 'admin' ? '/admin/certificates' : '/coordinator/certificates'
      }
    );
    return;
  }

  const volunteer = await VolunteerModel.findByUserId(user.id);
  if (!volunteer) {
    await sendTelegramMessage(chatId, 'No active volunteer profile found.');
    return;
  }

  const [issued] = await db.query(
    `SELECT c.id, c.type, c.verification_code, c.issued_on,
            e.title AS event_title, e.event_date
     FROM certificates c
     LEFT JOIN events e ON e.id = c.event_id
     WHERE c.volunteer_id = ?
     ORDER BY c.issued_on DESC, c.id DESC
     LIMIT 8`,
    [volunteer.id]
  );

  if (issued.length === 0) {
    await sendTelegramMessage(
      chatId,
      '<b>My NSS Certificates</b>\n\nNo certificates have been issued to your account yet. Once issued, you can download their official PDFs right here.',
      { buttonText: 'Open Certificates Page', buttonUrl: '/volunteer/certificates' }
    );
    return;
  }

  const lines = ['<b>My Issued NSS Certificates</b>', 'Tap a button below to download the official PDF:', ''];
  const buttons = [];

  for (const cert of issued) {
    const label =
      cert.type === 'completion'
        ? 'Completion Certificate'
        : cert.event_title || 'Event Certificate';
    const shortLabel = label.length > 34 ? `${label.slice(0, 31)}...` : label;
    lines.push(
      `• <b>${escapeHtml(label)}</b> (${escapeHtml(formatDateShort(cert.issued_on))})\n  Code: <code>${escapeHtml(cert.verification_code)}</code>`
    );
    buttons.push([{ text: `PDF: ${shortLabel}`, callback_data: `cert_${cert.id}` }]);
  }

  await sendTelegramMessage(chatId, lines.join('\n'), {
    callbackButtons: buttons,
    buttonText: 'View All in Portal',
    buttonUrl: '/volunteer/certificates'
  });
}

async function handleEventsCommand(chatId, user) {
  await EventModel.syncScheduledStatuses().catch(() => {});
  const scopedUnit = user.role === 'admin' ? null : user.unit_number;
  const params = [];
  let unitClause = '';
  if (scopedUnit) {
    unitClause = 'AND (e.unit_number IS NULL OR e.unit_number = ?)';
    params.push(scopedUnit);
  }

  const [rows] = await db.query(
    `SELECT e.id, e.title, e.event_date, e.start_time, e.end_time, e.venue, e.unit_number, e.status
     FROM events e
     WHERE e.status IN ('open', 'live', 'scheduled')
       ${unitClause}
     ORDER BY CASE e.status WHEN 'live' THEN 0 WHEN 'open' THEN 1 ELSE 2 END,
              e.event_date ASC, e.start_time ASC
     LIMIT 6`,
    params
  );

  if (rows.length === 0) {
    await sendTelegramMessage(
      chatId,
      '<b>Upcoming & Open NSS Events</b>\n\nThere are currently no open, live, or scheduled events.',
      {
        buttonText: 'Open Events Page',
        buttonUrl:
          user.role === 'admin'
            ? '/admin/events'
            : user.role === 'coordinator'
            ? '/coordinator/events'
            : '/volunteer/events'
      }
    );
    return;
  }

  const lines = ['<b>Open & Upcoming NSS Events</b>', ''];
  for (const ev of rows) {
    const statusBadge = String(ev.status || '').toUpperCase();
    const timeStr = `${String(ev.start_time || '').slice(0, 5)}-${String(ev.end_time || '').slice(0, 5)}`;
    lines.push(
      `• <b>${escapeHtml(ev.title)}</b> [${escapeHtml(statusBadge)}]\n  ${escapeHtml(formatDateShort(ev.event_date))} (${escapeHtml(timeStr)}) • ${escapeHtml(ev.venue)}${ev.unit_number ? ` • ${escapeHtml(ev.unit_number)}` : ' • All Units'}`
    );
  }

  await sendTelegramMessage(chatId, lines.join('\n'), {
    buttonText: 'Open Events in Portal',
    buttonUrl:
      user.role === 'admin'
        ? '/admin/events'
        : user.role === 'coordinator'
        ? '/coordinator/events'
        : '/volunteer/events'
  });
}

async function handleOdCommand(chatId, user) {
  const now = new Date();

  if (user.role !== 'volunteer') {
    const [pendingRows] = await db.query(
      `SELECT COUNT(*)::int AS pending_cnt FROM od_applications WHERE status = 'pending'`
    );
    const [winRows] = await db.query(
      `SELECT w.id, w.status, w.opening_at, w.closing_at, e.title
       FROM od_windows w
       JOIN events e ON e.id = w.event_id
       WHERE w.status IN ('open', 'scheduled')
       ORDER BY w.closing_at ASC
       LIMIT 10`
    );
    const openNow = winRows.filter((w) => computeWindowState(w, now) === 'open');
    const scheduledNow = winRows.filter((w) => computeWindowState(w, now) === 'scheduled');
    const lines = [
      '<b>On-Duty (OD) Overview</b>',
      '',
      `• Pending OD Applications: <b>${pendingRows[0]?.pending_cnt || 0}</b>`,
      `• Currently Open Windows: <b>${openNow.length}</b>`,
      `• Scheduled Windows: <b>${scheduledNow.length}</b>`
    ];
    for (const w of openNow.slice(0, 4)) {
      lines.push(`• Open: <b>${escapeHtml(w.title)}</b> (closes ${escapeHtml(formatIstParts(w.closing_at).display)})`);
    }

    await sendTelegramMessage(chatId, lines.join('\n'), {
      buttonText: 'Open OD Management',
      buttonUrl: user.role === 'admin' ? '/admin/od' : '/coordinator/dashboard'
    });
    return;
  }

  const volunteer = await VolunteerModel.findByUserId(user.id);
  if (!volunteer) {
    await sendTelegramMessage(chatId, 'No active volunteer profile found.');
    return;
  }

  const [apps] = await db.query(
    `SELECT a.status, a.admin_remarks, e.title, e.event_date
     FROM od_applications a
     JOIN events e ON e.id = a.event_id
     WHERE a.volunteer_id = ?
     ORDER BY a.applied_at DESC
     LIMIT 6`,
    [volunteer.id]
  );

  const [eligibleOpen] = await db.query(
    `SELECT e.title, w.closing_at
     FROM od_windows w
     JOIN events e ON e.id = w.event_id
     JOIN attendance att ON att.event_id = w.event_id AND att.volunteer_id = ? AND att.verified = TRUE
     LEFT JOIN od_applications app ON app.od_window_id = w.id AND app.volunteer_id = ?
     WHERE w.status IN ('open', 'scheduled')
       AND w.opening_at <= CURRENT_TIMESTAMP
       AND w.closing_at > CURRENT_TIMESTAMP
       AND app.id IS NULL
     ORDER BY w.closing_at ASC
     LIMIT 5`,
    [volunteer.id, volunteer.id]
  );

  const lines = ['<b>My On-Duty (OD) Status</b>', ''];
  if (eligibleOpen.length > 0) {
    lines.push('<b>Eligible to Apply Now:</b>');
    for (const win of eligibleOpen) {
      lines.push(
        `• <b>${escapeHtml(win.title)}</b> — Apply before ${escapeHtml(formatIstParts(win.closing_at).display)}`
      );
    }
    lines.push('');
  }

  if (apps.length === 0) {
    lines.push('No OD applications submitted yet.');
  } else {
    lines.push('<b>Recent Applications:</b>');
    for (const app of apps) {
      const remark = app.admin_remarks ? ` (${escapeHtml(app.admin_remarks)})` : '';
      lines.push(
        `• <b>${escapeHtml(app.title)}</b> (${escapeHtml(formatDateShort(app.event_date))}): <b>${escapeHtml(String(app.status).toUpperCase())}</b>${remark}`
      );
    }
  }

  await sendTelegramMessage(chatId, lines.join('\n'), {
    buttonText: 'Open OD Page',
    buttonUrl: '/volunteer/od'
  });
}

async function handleSlipCommand(chatId, user) {
  if (user.role !== 'volunteer') {
    await sendTelegramMessage(
      chatId,
      'Registration Slip PDFs are available for linked volunteer accounts.'
    );
    return;
  }
  const volunteer = await VolunteerModel.findByUserId(user.id);
  if (!volunteer || !volunteer.registration_id) {
    await sendTelegramMessage(chatId, 'No registration record found for your account.');
    return;
  }
  const registration = await RegistrationModel.findById(volunteer.registration_id);
  if (!registration) {
    await sendTelegramMessage(chatId, 'Could not locate your registration slip.');
    return;
  }

  await sendChatAction(chatId, 'upload_document').catch(() => {});
  const pdfBuffer = await generateRegistrationPDFBuffer(registration);
  const regCode = registration.registration_id || `NSS_${volunteer.id}`;
  await sendTelegramDocument(chatId, pdfBuffer, {
    filename: `NSS_Registration_${regCode}.pdf`,
    caption: `<b>NSS Registration Slip</b>\nRegistration ID: <code>${escapeHtml(regCode)}</code>\nUnit: <b>${escapeHtml(registration.unit_number || 'N/A')}</b>`,
    buttonText: 'Open Volunteer Profile',
    buttonUrl: '/volunteer/profile'
  });
}

async function handleReportCommand(chatId, user) {
  if (user.role !== 'admin' && user.role !== 'coordinator') {
    await sendTelegramMessage(
      chatId,
      'Access restricted: /report is available only for NSS Unit Leaders and Admins.'
    );
    return;
  }

  const scopedUnit = user.role === 'coordinator' ? user.unit_number : '';
  const unitParams = scopedUnit ? [scopedUnit] : [];
  const [report, applicantRows, odRows, eventRows] = await Promise.all([
    AttendanceReportModel.buildReport({ scopedUnit }),
    db.query(
      `SELECT COUNT(*)::int AS cnt FROM registrations WHERE status = 'Active' ${
        scopedUnit ? 'AND unit_number = ?' : ''
      }`,
      unitParams
    ),
    db.query(`SELECT COUNT(*)::int AS cnt FROM od_applications WHERE status = 'pending'`),
    db.query(
      `SELECT COUNT(*)::int AS cnt FROM events WHERE status IN ('open', 'live') ${
        scopedUnit ? 'AND (unit_number IS NULL OR unit_number = ?)' : ''
      }`,
      unitParams
    )
  ]);

  const ov = report.overallSummary || {};
  const lines = [
    `<b>Live NSS Report${scopedUnit ? ` (${escapeHtml(scopedUnit)})` : ' (University)'}</b>`,
    '',
    `• Active Volunteers: <b>${ov.totalVolunteers ?? 0}</b>`,
    `• Overall Attendance: <b>${ov.overallAttendancePercentage ?? 0}%</b>`,
    `• Pending Applicants (Active): <b>${applicantRows[0]?.[0]?.cnt || 0}</b>`,
    `• Pending OD Applications: <b>${odRows[0]?.[0]?.cnt || 0}</b>`,
    `• Active / Live Events: <b>${eventRows[0]?.[0]?.cnt || 0}</b>`
  ];

  await sendTelegramMessage(chatId, lines.join('\n'), {
    buttonText: 'Open Dashboard',
    buttonUrl: roleDashboardPath(user.role)
  });
}

async function handleStartCommand(chatId, fromUser, chatObj, token) {
  if (!token) {
    const existingUser = await NotificationModel.getUserByTelegramChatId(chatId);
    if (existingUser) {
      await handleHelp(chatId, existingUser);
      return;
    }
    await sendTelegramMessage(
      chatId,
      'Welcome to <b>Pondicherry University NSS Alerts</b>!\n\nTo connect your account, open the portal, log in, open the <b>Notification Bell</b>, and click <b>Connect Telegram</b>.',
      { buttonText: 'Open NSS PU Portal', buttonUrl: '/login' }
    );
    return;
  }

  const check = verifyTelegramLinkToken(token);
  if (!check.valid) {
    await sendTelegramMessage(
      chatId,
      `⚠️ Could not link your account: ${escapeHtml(check.reason)}\n\nPlease open the portal and click <b>Connect Telegram</b> again.`,
      { buttonText: 'Open NSS PU Portal', buttonUrl: '/login' }
    );
    return;
  }

  const username = fromUser?.username || chatObj?.username || null;
  const linked = await NotificationModel.linkTelegramChat(check.userId, { chatId, username });
  if (!linked) {
    await sendTelegramMessage(
      chatId,
      '❌ Account not found. Please log in to NSS PU Portal and try again.'
    );
    return;
  }

  const status = await NotificationModel.getTelegramStatusForUser(check.userId);
  const role = status.userRole || 'volunteer';

  await sendTelegramMessage(
    chatId,
    `✅ <b>Connected to NSS PU Portal!</b>\n\nAccount: <b>${escapeHtml(status.userName || 'NSS User')}</b> (${escapeHtml(role)})\n\nYou will now receive instant NSS alerts${
      role === 'admin' || role === 'coordinator' ? ', live summaries, and 2FA login OTPs' : ' and official PDFs'
    } right here.\nUse the buttons below or type /help anytime.`,
    {
      callbackButtons: quickMenuButtons(role),
      buttonText: 'Open Dashboard',
      buttonUrl: roleDashboardPath(role)
    }
  );
}

async function handleCertificateCallback(callbackQuery, certId, originUrl) {
  const chatId = callbackQuery.message?.chat?.id;
  if (!chatId) {
    await answerCallbackQuery(callbackQuery.id, { text: 'Chat unavailable.', showAlert: true });
    return;
  }

  const user = await NotificationModel.getUserByTelegramChatId(chatId);
  if (!user) {
    await answerCallbackQuery(callbackQuery.id, {
      text: 'Please connect your NSS PU account from the portal first.',
      showAlert: true
    });
    return;
  }

  await answerCallbackQuery(callbackQuery.id, { text: 'Preparing your certificate PDF...' });
  await sendChatAction(chatId, 'upload_document').catch(() => {});

  const result = await generateCertificatePdfForUser(certId, user.id, originUrl);
  if (!result.ok) {
    await sendTelegramMessage(chatId, `⚠️ ${escapeHtml(result.reason || 'Could not generate certificate PDF.')}`);
    return;
  }

  const { cert, pdfBuffer } = result;
  const certTitle =
    cert.type === 'completion'
      ? 'NSS Completion Certificate'
      : cert.event_title || 'NSS Event Certificate';

  await sendTelegramDocument(chatId, pdfBuffer, {
    filename: `NSS_Certificate_${cert.verification_code}.pdf`,
    caption: `🎓 <b>${escapeHtml(certTitle)}</b>\nRecipient: <b>${escapeHtml(cert.volunteer_name)}</b>\nCode: <code>${escapeHtml(cert.verification_code)}</code>`,
    buttonText: 'Verify Certificate Online',
    buttonUrl: `/verify/${cert.verification_code}`
  });
}

async function dispatchAuthenticatedCommand(chatId, commandKey, user) {
  switch (commandKey) {
    case 'attendance':
      return handleAttendanceCommand(chatId, user);
    case 'certificates':
      return handleCertificatesCommand(chatId, user);
    case 'events':
      return handleEventsCommand(chatId, user);
    case 'od':
      return handleOdCommand(chatId, user);
    case 'slip':
      return handleSlipCommand(chatId, user);
    case 'report':
      return handleReportCommand(chatId, user);
    case 'help':
      return handleHelp(chatId, user);
    default:
      return handleHelp(chatId, user);
  }
}

async function processTelegramWebhookUpdate(update, originUrl = null) {
  if (!update || typeof update !== 'object') return;

  if (update.callback_query) {
    const cq = update.callback_query;
    const data = String(cq.data || '').trim();
    const chatId = cq.message?.chat?.id;

    const certMatch = data.match(/^cert_(\d+)$/);
    if (certMatch) {
      await handleCertificateCallback(cq, Number(certMatch[1]), originUrl);
      return;
    }

    const cmdMatch = data.match(/^cmd_(attendance|certificates|events|od|slip|report|help)$/);
    if (cmdMatch && chatId) {
      await answerCallbackQuery(cq.id);
      const user = await NotificationModel.getUserByTelegramChatId(chatId);
      if (!user) {
        await sendTelegramMessage(
          chatId,
          'Please connect your account first via NSS PU Portal -> Notification Bell -> Connect Telegram.',
          { buttonText: 'Open NSS PU Portal', buttonUrl: '/login' }
        );
        return;
      }
      await dispatchAuthenticatedCommand(chatId, cmdMatch[1], user);
      return;
    }

    await answerCallbackQuery(cq.id);
    return;
  }

  const msg = update.message;
  const chatId = msg?.chat?.id;
  const text = typeof msg?.text === 'string' ? msg.text.trim() : '';
  if (!chatId || !text) return;

  if (/^\/start(?:\s+|$)/i.test(text)) {
    const parts = text.split(/\s+/);
    const token = parts[1] || '';
    await handleStartCommand(chatId, msg.from, msg.chat, token);
    return;
  }

  if (/^\/(stop|unlink)(?:\s|$)/i.test(text)) {
    await NotificationModel.unlinkTelegramByChatIds([chatId]);
    await sendTelegramMessage(
      chatId,
      '🔕 Disconnected from NSS PU Portal notifications. You can reconnect anytime from your portal Notification Bell.'
    );
    return;
  }

  const cmdMatch = text.match(/^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s|$)/i);
  const cmdName = cmdMatch ? cmdMatch[1].toLowerCase() : null;

  const user = await NotificationModel.getUserByTelegramChatId(chatId);
  if (!user) {
    await sendTelegramMessage(
      chatId,
      'Your Telegram chat is not linked to an NSS PU account yet.\nLog in to the portal, open the <b>Notification Bell</b>, and click <b>Connect Telegram</b>.',
      { buttonText: 'Open NSS PU Portal', buttonUrl: '/login' }
    );
    return;
  }

  if (
    cmdName &&
    ['attendance', 'certificates', 'events', 'od', 'slip', 'report', 'help'].includes(cmdName)
  ) {
    await dispatchAuthenticatedCommand(chatId, cmdName, user);
    return;
  }

  await handleHelp(chatId, user);
}

module.exports = {
  processTelegramWebhookUpdate
};
