const crypto = require('crypto');
const db = require('../config/database');
const constants = require('../config/constants');
const RegistrationModel = require('../models/registrationModel');
const VolunteerModel = require('../models/volunteerModel');
const { collectRegistrationValidation } = require('../middleware/validationMiddleware');
const {
  buildRegistrationPayload,
  mapRegistrationDuplicateError
} = require('./registrationController');
const { applySelectionStatusTransition } = require('./applicantsController');
const { sendLegacyClaimOtpEmail } = require('../utils/emailService');
const { logAudit } = require('../utils/auditLogger');
const { cacheBumpVersion, cacheDel, invalidateUserCache } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');
const { computeAdjustedPercentage } = require('../utils/attendanceReportHelper');

const OTP_TTL_MS = 10 * 60 * 1000;
const VERIFIED_TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

let mailOverride = null;

/**
 * Optional test hook allowing automated integration tests to capture emails without SMTP.
 * @param {object|null} overrideHandlers
 */
function setLegacyMailOverride(overrideHandlers) {
  mailOverride = overrideHandlers || null;
}

function normalizeUid(raw) {
  return String(raw || '').trim().toUpperCase();
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function getSigningSecret() {
  const secret = process.env.SESSION_SECRET || process.env.AADHAAR_ENCRYPTION_KEY;
  if (secret) return String(secret);
  if (process.env.NODE_ENV !== 'production') return 'dev-legacy-uid-otp-secret';
  throw new Error('SESSION_SECRET or AADHAAR_ENCRYPTION_KEY must be set in production.');
}

function signPayload(payloadObj) {
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
}

function verifyOtpHash(candidateOtp, expectedHash) {
  const candidateHash = hashOtp(candidateOtp);
  const a = Buffer.from(candidateHash, 'utf8');
  const b = Buffer.from(String(expectedHash || ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function buildPortalUrls(req) {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return {
    loginUrl: `${baseUrl}/login`,
    resetUrl: `${baseUrl}/forgot-password`
  };
}

function buildLegacyAttendanceSummary(legacyRow, postCutoffClosedCount = 0) {
  const mandatoryAttended = Number(legacyRow?.mandatory_attended || 0);
  const mandatoryConducted = Number(legacyRow?.mandatory_conducted || 0);
  const specialAttended = Number(legacyRow?.special_attended || 0);
  const bonusPct = Number(legacyRow?.bonus_pct || 0);
  const tap = mandatoryAttended + specialAttended;
  const conducted = mandatoryConducted + Number(postCutoffClosedCount || 0);
  const percentage = computeAdjustedPercentage(tap, conducted, bonusPct, true) ?? 0;

  return {
    mandatory_attended: mandatoryAttended,
    mandatory_conducted: mandatoryConducted,
    special_attended: specialAttended,
    bonus_pct: bonusPct,
    tap,
    conducted,
    post_cutoff_events: Number(postCutoffClosedCount || 0),
    percentage
  };
}

async function getPostCutoffClosedCount(unitNumber, executor = db.pool) {
  const { rows } = await executor.query(
    `SELECT COUNT(*)::int AS cnt
     FROM events
     WHERE status = 'closed'
       AND COALESCE(is_special, FALSE) = FALSE
       AND TO_CHAR(event_date, 'YYYY-MM-DD') > '2026-12-18'
       AND (unit_number IS NULL OR unit_number = $1)`,
    [unitNumber]
  );
  return rows[0]?.cnt || 0;
}

async function fetchUnclaimedLegacyRecord(uid, executor = db.pool) {
  const cleanUid = normalizeUid(uid);
  if (!cleanUid) {
    return { status: 'missing', legacy: null };
  }

  const { rows: legacyRows } = await executor.query(
    `SELECT uid, name, unit_number, department,
            mandatory_attended, mandatory_conducted, special_attended, bonus_pct, claimed_at
     FROM legacy_volunteers
     WHERE uid = $1
     LIMIT 1`,
    [cleanUid]
  );
  if (legacyRows.length === 0) {
    return { status: 'not_found', legacy: null };
  }

  const legacy = legacyRows[0];
  if (legacy.claimed_at) {
    return { status: 'claimed', legacy };
  }

  const { rows: regRows } = await executor.query(
    'SELECT id FROM registrations WHERE registration_id = $1 LIMIT 1',
    [cleanUid]
  );
  if (regRows.length > 0) {
    return { status: 'claimed', legacy };
  }

  return { status: 'available', legacy };
}

/**
 * POST /api/legacy/lookup
 * Looks up a 2026-2028 legacy UID and returns identity + carried-over NSS attendance summary.
 */
exports.lookupLegacyUid = async (req, res) => {
  try {
    const uid = normalizeUid(req.body?.uid || req.query?.uid);
    if (!uid) {
      return res.status(400).json({ success: false, error: 'Please enter your PU NSS UID.' });
    }

    const { status, legacy } = await fetchUnclaimedLegacyRecord(uid);
    if (status === 'not_found') {
      return res.status(404).json({
        success: false,
        error: 'PU NSS UID not found in the 2026–2028 volunteer records.'
      });
    }
    if (status === 'claimed') {
      return res.status(409).json({
        success: false,
        claimed: true,
        error: 'This PU NSS UID has already been claimed. Please sign in or reset your password.'
      });
    }

    const postCutoffClosedCount = await getPostCutoffClosedCount(legacy.unit_number);
    const attendance = buildLegacyAttendanceSummary(legacy, postCutoffClosedCount);

    return res.json({
      success: true,
      volunteer: {
        uid: legacy.uid,
        name: legacy.name,
        unit_number: legacy.unit_number,
        department: legacy.department
      },
      attendance
    });
  } catch (err) {
    console.error('Legacy UID lookup error:', err);
    return res.status(500).json({ success: false, error: 'Failed to look up PU NSS UID.' });
  }
};

/**
 * POST /api/legacy/send-otp
 * Sends a 6-digit email verification code for claiming a legacy UID.
 */
exports.sendLegacyClaimOtp = async (req, res) => {
  try {
    const uid = normalizeUid(req.body?.uid);
    const email = normalizeEmail(req.body?.email);

    if (!uid) {
      return res.status(400).json({ success: false, error: 'PU NSS UID is required.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const { status } = await fetchUnclaimedLegacyRecord(uid);
    if (status === 'not_found') {
      return res.status(404).json({
        success: false,
        error: 'PU NSS UID not found in the 2026–2028 volunteer records.'
      });
    }
    if (status === 'claimed') {
      return res.status(409).json({
        success: false,
        error: 'This PU NSS UID has already been claimed. Please sign in or reset your password.'
      });
    }

    const { rows: existingRegEmail } = await db.pool.query(
      'SELECT id FROM registrations WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (existingRegEmail.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'A registration already exists with this Email Address.'
      });
    }

    const { rows: existingUsers } = await db.pool.query(
      'SELECT role FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (existingUsers.length > 0 && existingUsers[0].role !== 'volunteer') {
      return res.status(409).json({
        success: false,
        error: `Email ${email} already belongs to a ${existingUsers[0].role} account.`
      });
    }

    const otpCode = String(crypto.randomInt(100000, 999999));
    const otpHash = hashOtp(otpCode);
    const exp = Date.now() + OTP_TTL_MS;

    if (mailOverride && typeof mailOverride.sendOtp === 'function') {
      await mailOverride.sendOtp(email, otpCode, uid);
    } else {
      await sendLegacyClaimOtpEmail(email, otpCode, uid);
    }

    if (req.session) {
      req.session.legacyOtp = {
        uid,
        email,
        otpHash,
        exp,
        attempts: 0,
        verified: false
      };
    }

    const otpChallengeToken = signPayload({
      kind: 'legacy_otp_challenge',
      uid,
      email,
      otpHash,
      exp
    });

    const saveAndRespond = () =>
      res.json({
        success: true,
        otpChallengeToken,
        message: `Verification OTP sent to ${email}.`
      });

    if (req.session && typeof req.session.save === 'function') {
      return req.session.save(saveAndRespond);
    }
    return saveAndRespond();
  } catch (err) {
    console.error('Legacy claim OTP send error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send verification OTP email.' });
  }
};

/**
 * POST /api/legacy/verify-otp
 * Verifies the 6-digit email OTP before completing UID claim.
 */
exports.verifyLegacyClaimOtp = async (req, res) => {
  try {
    const uid = normalizeUid(req.body?.uid);
    const email = normalizeEmail(req.body?.email);
    const otp = String(req.body?.otp || '').trim();
    const challengeToken = req.body?.otpChallengeToken;

    if (!uid || !email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        error: 'UID, email, and 6-digit verification OTP are required.'
      });
    }

    const sessionRecord = req.session?.legacyOtp;
    const tokenRecord = verifySignedPayload(challengeToken);

    let matchedSource = null;
    if (
      sessionRecord &&
      sessionRecord.uid === uid &&
      sessionRecord.email === email &&
      Date.now() <= sessionRecord.exp
    ) {
      if ((sessionRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
        return res.status(429).json({
          success: false,
          error: 'Too many invalid OTP attempts. Please request a new OTP.'
        });
      }
      if (verifyOtpHash(otp, sessionRecord.otpHash)) {
        matchedSource = 'session';
        sessionRecord.verified = true;
      } else {
        sessionRecord.attempts = (sessionRecord.attempts || 0) + 1;
        if (req.session && typeof req.session.save === 'function') {
          return req.session.save(() =>
            res.status(400).json({ success: false, error: 'Invalid OTP code. Please try again.' })
          );
        }
        return res.status(400).json({ success: false, error: 'Invalid OTP code. Please try again.' });
      }
    }

    if (
      !matchedSource &&
      tokenRecord &&
      tokenRecord.kind === 'legacy_otp_challenge' &&
      tokenRecord.uid === uid &&
      tokenRecord.email === email &&
      verifyOtpHash(otp, tokenRecord.otpHash)
    ) {
      matchedSource = 'token';
    }

    if (!matchedSource) {
      return res.status(400).json({
        success: false,
        error: 'Invalid or expired OTP code. Please request a new OTP.'
      });
    }

    const claimVerificationToken = signPayload({
      kind: 'legacy_otp_verified',
      uid,
      email,
      verified: true,
      exp: Date.now() + VERIFIED_TOKEN_TTL_MS
    });

    if (req.session && typeof req.session.save === 'function') {
      return req.session.save(() =>
        res.json({
          success: true,
          verified: true,
          claimVerificationToken,
          message: 'Email verified successfully.'
        })
      );
    }

    return res.json({
      success: true,
      verified: true,
      claimVerificationToken,
      message: 'Email verified successfully.'
    });
  } catch (err) {
    console.error('Legacy OTP verify error:', err);
    return res.status(500).json({ success: false, error: 'Failed to verify OTP.' });
  }
};

function isOtpVerifiedForRequest(req, uid, email) {
  const sess = req.session?.legacyOtp;
  if (sess && sess.verified === true && sess.uid === uid && sess.email === email && Date.now() <= sess.exp) {
    return true;
  }
  const token = verifySignedPayload(req.body?.claimVerificationToken);
  if (
    token &&
    token.kind === 'legacy_otp_verified' &&
    token.verified === true &&
    token.uid === uid &&
    token.email === email
  ) {
    return true;
  }
  return false;
}

/**
 * POST /api/legacy/claim
 * Claims a 2026-2028 PU NSS UID, auto-selects volunteer, and provisions login in a single DB transaction.
 * Remains open even when general registrations are closed.
 */
exports.claimLegacyUid = async (req, res) => {
  const uid = normalizeUid(req.body?.uid);
  const email = normalizeEmail(req.body?.email);

  if (!uid) {
    return res.status(400).json({ success: false, error: 'PU NSS UID is required.' });
  }

  if (!isOtpVerifiedForRequest(req, uid, email)) {
    return res.status(403).json({
      success: false,
      error: 'Please verify your email address with the 6-digit OTP before submitting.'
    });
  }

  const client = await db.pool.connect();
  let insertedReg = null;

  try {
    await client.query('BEGIN');

    // Lock the legacy UID row first inside the transaction
    const { rows: lockedRows } = await client.query(
      'SELECT * FROM legacy_volunteers WHERE uid = $1 FOR UPDATE',
      [uid]
    );
    if (lockedRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: 'PU NSS UID not found in the 2026–2028 volunteer records.'
      });
    }

    const legacy = lockedRows[0];
    if (legacy.claimed_at) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        error: 'This PU NSS UID has already been claimed. Please sign in or check application status.'
      });
    }

    // Use the server's legacy record for identity/unit/department (not editable client values)
    const normalizedInput = {
      ...(req.body || {}),
      applicant_name: legacy.name,
      unit_number: legacy.unit_number,
      department: legacy.department,
      email
    };

    const { errors: validationErrors } = await collectRegistrationValidation(
      { body: normalizedInput, file: null },
      {
        ignorePortalClosed: true,
        skipCertificateRequirement: true,
        skipDepartmentMapCheck: true
      }
    );
    if (validationErrors.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        errors: validationErrors,
        error: validationErrors[0]?.msg || 'Please review highlighted validation errors.'
      });
    }

    const { rows: existingUsers } = await client.query(
      'SELECT role FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (existingUsers.length > 0 && existingUsers[0].role !== 'volunteer') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        error: `Email ${email} already belongs to a ${existingUsers[0].role} account.`
      });
    }

    const registrationData = buildRegistrationPayload(normalizedInput, {
      assignedUnit: legacy.unit_number,
      registrationId: legacy.uid
    });
    registrationData.applicant_name = legacy.name;
    registrationData.unit_number = legacy.unit_number;
    registrationData.department = legacy.department;
    registrationData.batch = '2026-2028';

    // Submit as Pending ('Active') until NSS Admin approves and triggers login provisioning
    insertedReg = await RegistrationModel.create(registrationData, {
      status: 'Active',
      client,
      returnRow: true
    });

    await client.query(
      'UPDATE legacy_volunteers SET claimed_at = NOW() WHERE uid = $1',
      [legacy.uid]
    );

    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rbErr) {}

    console.error('Legacy UID claim error:', err);
    if (err && (err.code === '23505' || err.code === 'ER_DUP_ENTRY')) {
      const msg = String(err.detail || err.message || '');
      if (msg.includes('registration_id') || err.constraint === 'registrations_registration_id_key') {
        return res.status(409).json({
          success: false,
          error: 'This PU NSS UID has already been claimed. Please sign in or check application status.'
        });
      }
      const mapped = mapRegistrationDuplicateError(err);
      return res.status(mapped.statusCode).json({
        success: false,
        error: mapped.errorMessage
      });
    }

    return res.status(500).json({
      success: false,
      error: 'An error occurred while claiming your PU NSS UID. Please try again.'
    });
  } finally {
    client.release();
  }

  // Post-commit cache invalidation, session receipt authorization & audit log (no login/password yet)
  if (req.session) {
    req.session.verifiedStudentRegId = insertedReg.registration_id;
    delete req.session.legacyOtp;
  }

  await Promise.all([
    cacheDel('nss:public:legacy_claim_open'),
    cacheBumpVersion('applications'),
    cacheBumpVersion('dash'),
    logAudit(
      'LEGACY_UID_CLAIM_SUBMITTED',
      'VOLUNTEER',
      `Submitted PU NSS UID ${insertedReg.registration_id} (${insertedReg.unit_number}) claim with email ${insertedReg.email} (pending Admin approval)`
    )
  ]).catch(() => {});
  await bumpSyncVersion().catch(() => {});

  const postCutoffClosedCount = await getPostCutoffClosedCount(insertedReg.unit_number);
  const { rows: finalLegRows } = await db.pool.query(
    `SELECT mandatory_attended, mandatory_conducted, special_attended, bonus_pct
     FROM legacy_volunteers WHERE uid = $1 LIMIT 1`,
    [insertedReg.registration_id]
  );
  const attendanceSummary = buildLegacyAttendanceSummary(
    finalLegRows[0] || {},
    postCutoffClosedCount
  );

  const responsePayload = {
    success: true,
    registrationId: insertedReg.registration_id,
    status: 'Active',
    pendingApproval: true,
    credentialsEmailed: false,
    attendance: attendanceSummary,
    registration: {
      registration_id: insertedReg.registration_id,
      applicant_name: insertedReg.applicant_name,
      unit_number: insertedReg.unit_number,
      department: insertedReg.department,
      course: insertedReg.course,
      year_of_study: insertedReg.year_of_study,
      status: insertedReg.status
    },
    message: `UID ${insertedReg.registration_id} claim submitted for NSS Admin approval. Once approved, your temporary login password will be sent to ${insertedReg.email}.`
  };

  if (req.session && typeof req.session.save === 'function') {
    return req.session.save(() => res.status(201).json(responsePayload));
  }
  return res.status(201).json(responsePayload);
};

/**
 * GET /api/admin/legacy-volunteers
 * Lists all 2026-2028 legacy UIDs with claimed/unclaimed status for the Admin panel.
 */
exports.listAdminLegacyVolunteers = async (req, res) => {
  try {
    const filter = String(req.query.filter || 'all').toLowerCase();
    const unit = String(req.query.unit || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const { rows } = await db.pool.query(
      `SELECT lv.uid, lv.name, lv.unit_number, lv.department,
              lv.mandatory_attended, lv.mandatory_conducted,
              lv.special_attended, lv.bonus_pct,
              lv.claimed_at,
              r.email AS claimed_email,
              r.status AS claim_status,
              r.id AS registration_row_id,
              v.id AS volunteer_id,
              u.id AS user_id
       FROM legacy_volunteers lv
       LEFT JOIN registrations r ON r.registration_id = lv.uid
       LEFT JOIN volunteers v ON v.registration_id = r.id
       LEFT JOIN users u ON u.id = v.user_id
       ORDER BY lv.unit_number ASC, lv.uid ASC`
    );

    const enriched = rows.map((r) => {
      const summaryRow = buildLegacyAttendanceSummary(r, 0);
      let state = 'unclaimed';
      if (r.claim_status === 'Selected' || (r.claimed_at && r.volunteer_id)) {
        state = 'approved';
      } else if (r.claim_status === 'Rejected') {
        state = 'rejected';
      } else if (r.claimed_at || r.claim_status === 'Active') {
        state = 'pending';
      }
      return {
        ...r,
        claim_state: state,
        bonus_pct: Number(r.bonus_pct || 0),
        tap: summaryRow.tap,
        base_percentage: summaryRow.percentage
      };
    });

    const total = enriched.length;
    const pending = enriched.filter((r) => r.claim_state === 'pending').length;
    const approved = enriched.filter((r) => r.claim_state === 'approved').length;
    const unclaimed = enriched.filter((r) => r.claim_state === 'unclaimed').length;

    const summary = {
      total,
      claimed: enriched.filter((r) => r.claim_state !== 'unclaimed').length,
      pending,
      approved,
      unclaimed,
      allClaimed: total > 0 && unclaimed === 0,
      allCompleted: total > 0 && unclaimed === 0 && pending === 0
    };

    const filtered = enriched.filter((r) => {
      if (filter === 'claimed' && r.claim_state === 'unclaimed') return false;
      if (filter === 'pending' && r.claim_state !== 'pending') return false;
      if (filter === 'approved' && r.claim_state !== 'approved') return false;
      if (filter === 'unclaimed' && r.claim_state !== 'unclaimed') return false;
      if (unit && r.unit_number !== unit) return false;
      if (q) {
        const hay = `${r.uid} ${r.name} ${r.department} ${r.claimed_email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return res.json({ success: true, summary, volunteers: filtered });
  } catch (err) {
    console.error('Admin legacy list error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load legacy UID records.' });
  }
};

/**
 * POST /api/admin/legacy-volunteers/:uid/approve
 * Admin-only approval of a pending 2026-2028 UID claim (provisions account & sends temporary password).
 */
exports.approveLegacyClaim = async (req, res) => {
  const uid = normalizeUid(req.params.uid);
  if (!uid) {
    return res.status(400).json({ success: false, error: 'UID parameter is required.' });
  }

  try {
    const { rows } = await db.pool.query(
      'SELECT id, registration_id, status FROM registrations WHERE registration_id = $1 LIMIT 1',
      [uid]
    );
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'No submitted claim registration found for this UID yet.'
      });
    }

    const regRow = rows[0];
    const { loginUrl, resetUrl } = buildPortalUrls(req);
    const result = await applySelectionStatusTransition({
      regId: regRow.id,
      status: 'Selected',
      actorUser: req.user,
      confirmOverride: true,
      loginUrl,
      resetUrl,
      onApprovalEmail:
        mailOverride && typeof mailOverride.sendApproval === 'function'
          ? (reg, { tempPassword, loginUrl: lUrl }) =>
              mailOverride.sendApproval(reg, tempPassword, lUrl)
          : null,
      onResetNoticeEmail:
        mailOverride && typeof mailOverride.sendResetNotice === 'function'
          ? (reg, urls) => mailOverride.sendResetNotice(reg, urls)
          : null
    });

    if (!result.ok) {
      return res.status(result.statusCode || 400).json({
        success: false,
        error: result.error || 'Failed to approve legacy UID claim.'
      });
    }

    return res.json({
      success: true,
      registration_id: result.registration_id,
      status: result.status,
      accountCreated: result.accountCreated,
      emailSent: result.emailSent,
      emailError: result.emailError,
      message: result.accountCreated
        ? `Approved ${uid}. Login created and temporary password email ${
            result.emailSent ? 'sent' : 'queued/failed'
          }.`
        : `Approved ${uid}.`
    });
  } catch (err) {
    console.error('Admin approve legacy claim error:', err);
    return res.status(500).json({ success: false, error: 'Failed to approve legacy UID claim.' });
  }
};

function validateLegacyAttendanceFields(body) {
  const mandatoryAttended = Number(body?.mandatory_attended ?? 0);
  const mandatoryConducted = Number(body?.mandatory_conducted ?? 0);
  const specialAttended = Number(body?.special_attended ?? 0);
  const bonusPct = Number(body?.bonus_pct ?? 0);

  if (
    !Number.isInteger(mandatoryAttended) ||
    mandatoryAttended < 0 ||
    !Number.isInteger(mandatoryConducted) ||
    mandatoryConducted < 0 ||
    !Number.isInteger(specialAttended) ||
    specialAttended < 0 ||
    Number.isNaN(bonusPct) ||
    bonusPct < 0 ||
    bonusPct > 100
  ) {
    return {
      ok: false,
      error: 'TNMPVA, TNMPUC, TNSPVA must be integers >= 0 and Bonus % must be between 0 and 100.'
    };
  }

  return {
    ok: true,
    mandatoryAttended,
    mandatoryConducted,
    specialAttended,
    bonusPct: Math.round(bonusPct * 100) / 100
  };
}

/**
 * POST /api/admin/legacy-volunteers
 * Admin-only addition of a missed 2026-2028 volunteer directly into legacy_volunteers.
 */
exports.createAdminLegacyVolunteer = async (req, res) => {
  const uid = normalizeUid(req.body?.uid);
  const name = String(req.body?.name || '').trim().toUpperCase();
  const unitNumber = String(req.body?.unit_number || '').trim().toUpperCase();
  const department = String(req.body?.department || '').trim();

  if (!uid || !/^PUNSS-U\d{3,6}$/.test(uid)) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid PU NSS UID (e.g., PUNSS-U1163).'
    });
  }
  if (!name || name.length > 150) {
    return res.status(400).json({ success: false, error: 'Full Name is required (max 150 chars).' });
  }
  if (!constants.UNITS.includes(unitNumber)) {
    return res.status(400).json({ success: false, error: 'Please select a valid NSS Unit.' });
  }
  if (!department || department.length > 150) {
    return res.status(400).json({ success: false, error: 'Department / School / Centre is required.' });
  }

  const attCheck = validateLegacyAttendanceFields(req.body);
  if (!attCheck.ok) {
    return res.status(400).json({ success: false, error: attCheck.error });
  }

  try {
    const { rows: existingLegacy } = await db.pool.query(
      'SELECT uid FROM legacy_volunteers WHERE uid = $1 LIMIT 1',
      [uid]
    );
    if (existingLegacy.length > 0) {
      return res.status(409).json({
        success: false,
        error: `PU NSS UID ${uid} already exists in the 2026–2028 records.`
      });
    }

    const { rows: existingReg } = await db.pool.query(
      'SELECT registration_id FROM registrations WHERE registration_id = $1 LIMIT 1',
      [uid]
    );
    if (existingReg.length > 0) {
      return res.status(409).json({
        success: false,
        error: `PU NSS UID ${uid} is already in use by an existing registration.`
      });
    }

    const { rows } = await db.pool.query(
      `INSERT INTO legacy_volunteers (
         uid, name, unit_number, department,
         mandatory_attended, mandatory_conducted, special_attended, bonus_pct
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING uid, name, unit_number, department,
                 mandatory_attended, mandatory_conducted, special_attended, bonus_pct, claimed_at`,
      [
        uid,
        name,
        unitNumber,
        department,
        attCheck.mandatoryAttended,
        attCheck.mandatoryConducted,
        attCheck.specialAttended,
        attCheck.bonusPct
      ]
    );

    const created = rows[0];
    const postCutoffClosedCount = await getPostCutoffClosedCount(created.unit_number);
    const attendance = buildLegacyAttendanceSummary(created, postCutoffClosedCount);

    await Promise.all([
      cacheDel('nss:public:legacy_claim_open'),
      cacheBumpVersion('applications'),
      cacheBumpVersion('dash'),
      cacheBumpVersion('attendance'),
      cacheBumpVersion('certificates'),
      logAudit(
        'LEGACY_UID_CREATE',
        req.user?.username || req.user?.email || 'ADMIN',
        `Added missed 2026-2028 volunteer ${uid} (${name}, ${unitNumber}, TAPV=${attendance.percentage}%)`
      )
    ]).catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({
      success: true,
      volunteer: {
        ...created,
        bonus_pct: Number(created.bonus_pct || 0),
        tap: attendance.tap,
        base_percentage: attendance.percentage
      },
      attendance,
      message: `Added ${uid} (${name}) to 2026–2028 Legacy UIDs.`
    });
  } catch (err) {
    console.error('Admin create legacy volunteer error:', err);
    if (err && err.code === '23505') {
      return res.status(409).json({
        success: false,
        error: `PU NSS UID ${uid} already exists in the 2026–2028 records.`
      });
    }
    return res.status(500).json({ success: false, error: 'Failed to add 2026–2028 volunteer.' });
  }
};

/**
 * PATCH /api/admin/legacy-volunteers/:uid/attendance
 * Admin-only edit of historical 2026-2028 attendance counts & bonus percentage.
 */
exports.updateLegacyAttendance = async (req, res) => {
  const uid = normalizeUid(req.params.uid);
  if (!uid) {
    return res.status(400).json({ success: false, error: 'UID parameter is required.' });
  }

  const attCheck = validateLegacyAttendanceFields(req.body);
  if (!attCheck.ok) {
    return res.status(400).json({ success: false, error: attCheck.error });
  }
  const { mandatoryAttended, mandatoryConducted, specialAttended, bonusPct } = attCheck;

  try {
    const { rows } = await db.pool.query(
      `UPDATE legacy_volunteers
       SET mandatory_attended = $2,
           mandatory_conducted = $3,
           special_attended = $4,
           bonus_pct = $5
       WHERE uid = $1
       RETURNING uid, name, unit_number, department,
                 mandatory_attended, mandatory_conducted, special_attended, bonus_pct, claimed_at`,
      [uid, mandatoryAttended, mandatoryConducted, specialAttended, bonusPct]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Legacy UID not found.' });
    }

    const updated = rows[0];
    const postCutoffClosedCount = await getPostCutoffClosedCount(updated.unit_number);
    const attendance = buildLegacyAttendanceSummary(updated, postCutoffClosedCount);

    await Promise.all([
      cacheBumpVersion('dash'),
      cacheBumpVersion('attendance'),
      cacheBumpVersion('certificates'),
      logAudit(
        'LEGACY_ATTENDANCE_UPDATE',
        req.user?.username || req.user?.email || 'ADMIN',
        `Updated legacy attendance for ${uid}: TNMPVA=${mandatoryAttended}, TNMPUC=${mandatoryConducted}, TNSPVA=${specialAttended}, bonus=${bonusPct}% (TAPV=${attendance.percentage}%)`
      )
    ]).catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.json({
      success: true,
      volunteer: {
        ...updated,
        bonus_pct: Number(updated.bonus_pct || 0),
        tap: attendance.tap,
        base_percentage: attendance.percentage
      },
      attendance,
      message: `Updated historical attendance for ${uid} (${attendance.percentage}%).`
    });
  } catch (err) {
    console.error('Admin update legacy attendance error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update legacy attendance.' });
  }
};

/**
 * POST /api/admin/legacy-volunteers/:uid/reset
 * Admin-only reset of a wrongly claimed legacy UID.
 */
exports.resetLegacyClaim = async (req, res) => {
  const uid = normalizeUid(req.params.uid);
  if (!uid) {
    return res.status(400).json({ success: false, error: 'UID parameter is required.' });
  }

  const client = await db.pool.connect();
  let removedUserId = null;

  try {
    await client.query('BEGIN');

    const { rows: legacyRows } = await client.query(
      'SELECT * FROM legacy_volunteers WHERE uid = $1 FOR UPDATE',
      [uid]
    );
    if (legacyRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'Legacy UID not found.' });
    }

    const legacy = legacyRows[0];
    const { rows: regRows } = await client.query(
      'SELECT id, email FROM registrations WHERE registration_id = $1 FOR UPDATE',
      [uid]
    );

    if (!legacy.claimed_at && regRows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, error: 'This UID is not currently claimed.' });
    }

    let claimedEmailForAudit = 'unknown email';
    if (regRows.length > 0) {
      claimedEmailForAudit = regRows[0].email || 'unknown email';
      const regId = regRows[0].id;
      const { rows: volRows } = await client.query(
        'SELECT id, user_id FROM volunteers WHERE registration_id = $1',
        [regId]
      );
      const linkedUserIds = [...new Set(volRows.map((v) => v.user_id).filter(Boolean))];

      // Deleting registration cascades to volunteers, attendance, signups, OD, and certificates
      await client.query('DELETE FROM registrations WHERE id = $1', [regId]);

      for (const userId of linkedUserIds) {
        const { rows: deletedUsers } = await client.query(
          `DELETE FROM users
           WHERE id = $1
             AND role = 'volunteer'
             AND NOT EXISTS (SELECT 1 FROM volunteers WHERE user_id = $1)
           RETURNING id`,
          [userId]
        );
        if (deletedUsers.length > 0) {
          removedUserId = deletedUsers[0].id;
        }
      }
    }

    await client.query(
      'UPDATE legacy_volunteers SET claimed_at = NULL WHERE uid = $1',
      [uid]
    );

    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rbErr) {}
    console.error('Admin legacy reset error:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset claimed UID.' });
  } finally {
    client.release();
  }

  await Promise.all([
    cacheDel('nss:public:legacy_claim_open'),
    cacheBumpVersion('applications'),
    cacheBumpVersion('users'),
    cacheBumpVersion('attendance'),
    cacheBumpVersion('certificates'),
    removedUserId ? invalidateUserCache(removedUserId) : Promise.resolve(),
    logAudit(
      'LEGACY_UID_RESET',
      req.user?.username || req.user?.email || 'ADMIN',
      `Reset claimed legacy UID ${uid}`
    )
  ]).catch(() => {});
  await bumpSyncVersion().catch(() => {});

  return res.json({
    success: true,
    uid,
    message: `Claim reset for ${uid}. The volunteer can now re-claim their UID cleanly.`
  });
};

exports.setLegacyMailOverride = setLegacyMailOverride;
exports.fetchUnclaimedLegacyRecord = fetchUnclaimedLegacyRecord;
