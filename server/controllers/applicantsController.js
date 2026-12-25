const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const db = require('../config/database');
const RegistrationModel = require('../models/registrationModel');
const VolunteerModel = require('../models/volunteerModel');
const SettingsModel = require('../models/settingsModel');
const constants = require('../config/constants');
const { computeVolunteerBatch } = require('../utils/helpers');
const { collectRegistrationValidation } = require('../middleware/validationMiddleware');
const {
  createRegistrationFromRequest,
  mapRegistrationDuplicateError
} = require('./registrationController');
const { generateRegistrationPDF } = require('../utils/pdfGenerator');
const {
  exportRegistrationsToExcel,
  exportSelectedRegistrationsToExcel,
  exportRejectedRegistrationsToExcel,
  exportActiveRegistrationsToExcel
} = require('../utils/excelExporter');
const { logAudit } = require('../utils/auditLogger');
const {
  sendSelectionApprovalEmail,
  sendRejectionEmail,
  sendLegacyPasswordResetNoticeEmail
} = require('../utils/emailService');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { cacheBumpVersion, cacheBumpVersions, cacheDel, invalidateUserCache } = require('../config/redis');

function generateTemporaryPassword() {
  return `${crypto.randomBytes(5).toString('hex')}Aa1!`;
}

function getEffectiveUnitFilter(req) {
  if (req.scopedUnit) return req.scopedUnit;
  return req.query.unit || '';
}

async function provisionVolunteerForRegistration(client, reg, { isLegacyUid = null } = {}) {
  let tempPassword = null;
  let newlyCreatedAccount = false;
  let existingUserAccount = false;
  let userId = null;
  const cleanEmail = reg.email.trim().toLowerCase();

  const { rows: userRows } = await client.query(
    'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
    [cleanEmail]
  );

  if (userRows.length > 0) {
    const existingUser = userRows[0];
    if (existingUser.role !== 'volunteer') {
      return {
        ok: false,
        statusCode: 409,
        error: `Email ${cleanEmail} already belongs to a ${existingUser.role} account.`
      };
    }
    userId = existingUser.id;
    existingUserAccount = true;
    await client.query(
      "UPDATE users SET name = $1, unit_number = $2, status = 'active' WHERE id = $3",
      [reg.applicant_name, reg.unit_number, userId]
    );
  } else {
    tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const { rows: createdUser } = await client.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
       VALUES ($1, $2, NULL, $3, 'volunteer', $4, 'active', TRUE)
       RETURNING id`,
      [reg.applicant_name, cleanEmail, passwordHash, reg.unit_number]
    );
    userId = createdUser[0].id;
    newlyCreatedAccount = true;
  }

  let isLegacyBatch = reg.batch === '2026-2028';
  if (typeof isLegacyUid === 'boolean') {
    isLegacyBatch = isLegacyUid || isLegacyBatch;
  } else {
    const { rows: legBatchRows } = await client.query(
      'SELECT 1 FROM legacy_volunteers WHERE uid = $1 LIMIT 1',
      [reg.registration_id]
    );
    isLegacyBatch = legBatchRows.length > 0 || isLegacyBatch;
  }
  const assignedBatch = computeVolunteerBatch(reg.created_at || new Date(), isLegacyBatch);

  if (!reg.batch || reg.batch !== assignedBatch) {
    await client.query(
      'UPDATE registrations SET batch = $1 WHERE id = $2 AND (batch IS NULL OR batch != $1)',
      [assignedBatch, reg.id]
    );
  }

  const { rows: createdVol } = await client.query(
    `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, batch, total_hours, status, credentials_email_sent)
     VALUES ($1, $2, $3, $4, $5, $6, 0, 'active', FALSE)
     ON CONFLICT (registration_id) DO NOTHING
     RETURNING id`,
    [userId, reg.id, reg.unit_number, reg.department, reg.year_of_study, assignedBatch]
  );

  return {
    ok: true,
    userId,
    volunteerId: createdVol[0]?.id || null,
    tempPassword,
    newlyCreatedAccount,
    existingUserAccount
  };
}

async function applySelectionStatusTransition({
  regId,
  status,
  actorUser,
  confirmOverride,
  loginUrl,
  resetUrl = null,
  onApprovalEmail = null,
  onResetNoticeEmail = null,
  deferPostWork = false
}) {
  const client = await db.pool.connect();
  let reg = null;
  let volunteerId = null;
  let volunteerUserId = null;
  let tempPassword = null;
  let newlyCreatedAccount = false;
  let existingUserAccount = false;
  let isLegacyUid = false;

  try {
    await client.query('BEGIN');

    const { rows: regRows } = await client.query(
      'SELECT * FROM registrations WHERE id = $1 FOR UPDATE',
      [regId]
    );
    if (regRows.length === 0) {
      await client.query('ROLLBACK');
      return { ok: false, statusCode: 404, error: 'Applicant not found.' };
    }
    reg = regRows[0];

    const { rows: legacyRows } = await client.query(
      'SELECT uid FROM legacy_volunteers WHERE uid = $1 LIMIT 1',
      [reg.registration_id]
    );
    isLegacyUid = legacyRows.length > 0;

    if (isLegacyUid && actorUser.role !== 'admin') {
      await client.query('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        error: 'Legacy 2026–2028 UID claims require NSS Admin approval.'
      };
    }

    if (actorUser.role === 'coordinator' && reg.unit_number !== actorUser.unit_number) {
      await client.query('ROLLBACK');
      return { ok: false, statusCode: 403, error: 'Access denied: applicant belongs to another NSS Unit.' };
    }

    const { rows: volRows } = await client.query(
      'SELECT * FROM volunteers WHERE registration_id = $1 FOR UPDATE',
      [reg.id]
    );
    const existingVol = volRows[0] || null;
    volunteerUserId = existingVol?.user_id || null;

    if (existingVol && status !== 'Selected') {
      if (!(actorUser.role === 'admin' && confirmOverride === true)) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          statusCode: 409,
          requiresAdminConfirm: true,
          error: 'A volunteer account already exists for this applicant. Admin confirmation is required to change status.'
        };
      }

      await client.query(
        'UPDATE registrations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [status, reg.id]
      );
      await client.query("UPDATE volunteers SET status = 'inactive' WHERE id = $1", [existingVol.id]);
      await client.query("UPDATE users SET status = 'inactive' WHERE id = $1", [existingVol.user_id]);
      await client.query('COMMIT');

      if (!deferPostWork) {
        await Promise.allSettled([
          invalidateUserCache(existingVol.user_id),
          cacheBumpVersions('applications', 'dash'),
          logAudit(
            'ADMIN_OVERRIDE_VOLUNTEER_STATUS',
            actorUser.username || actorUser.email,
            `Admin overrode ${reg.registration_id} status to ${status} and deactivated volunteer account`
          )
        ]);
      }

      return {
        ok: true,
        statusCode: 200,
        id: reg.id,
        registration_id: reg.registration_id,
        status,
        emailSent: null,
        deactivatedUserId: existingVol.user_id
      };
    }

    if (status === 'Selected') {
      const cleanEmail = reg.email.trim().toLowerCase();
      if (!existingVol) {
        const prov = await provisionVolunteerForRegistration(client, reg, { isLegacyUid });
        if (!prov.ok) {
          await client.query('ROLLBACK');
          return { ok: false, statusCode: prov.statusCode, error: prov.error };
        }
        volunteerId = prov.volunteerId;
        volunteerUserId = prov.userId;
        tempPassword = prov.tempPassword;
        newlyCreatedAccount = prov.newlyCreatedAccount;
        existingUserAccount = prov.existingUserAccount;
      } else {
        volunteerId = existingVol.id;
        volunteerUserId = existingVol.user_id;
        const { rows: conflictUsers } = await client.query(
          'SELECT id FROM users WHERE LOWER(email) = $1 AND id != $2 LIMIT 1',
          [cleanEmail, existingVol.user_id]
        );
        if (conflictUsers.length > 0) {
          await client.query('ROLLBACK');
          return {
            ok: false,
            statusCode: 409,
            error: `Email ${cleanEmail} already belongs to another portal user account.`
          };
        }
        await client.query(
          "UPDATE volunteers SET unit_number = $1, department = $2, year_of_study = $3, status = 'active' WHERE id = $4",
          [reg.unit_number, reg.department, reg.year_of_study, existingVol.id]
        );
        await client.query(
          "UPDATE users SET name = $1, email = $2, unit_number = $3, status = 'active' WHERE id = $4",
          [reg.applicant_name, cleanEmail, reg.unit_number, existingVol.user_id]
        );
      }
    }

    await client.query(
      'UPDATE registrations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [status, reg.id]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  // Run email, cache clear, audit, and notifications concurrently after COMMIT
  let emailSent = null;
  let emailError = null;

  const emailTask = async () => {
    if (status === 'Selected' && newlyCreatedAccount && tempPassword) {
      try {
        if (onApprovalEmail) {
          await onApprovalEmail(reg, { tempPassword, loginUrl });
        } else {
          await sendSelectionApprovalEmail(reg, { tempPassword, loginUrl, throwOnError: true });
        }
        emailSent = true;
        if (volunteerId) {
          await VolunteerModel.markCredentialsEmailSent(volunteerId, true).catch(() => {});
        }
      } catch (mailErr) {
        emailSent = false;
        emailError = mailErr.message;
      }
    } else if (status === 'Selected' && existingUserAccount && isLegacyUid) {
      try {
        if (onResetNoticeEmail) {
          await onResetNoticeEmail(reg, { loginUrl, resetUrl });
        } else {
          await sendLegacyPasswordResetNoticeEmail(reg, { loginUrl, resetUrl });
        }
        emailSent = true;
      } catch (mailErr) {
        emailSent = false;
        emailError = mailErr.message;
      }
    } else if (status === 'Rejected') {
      try {
        await sendRejectionEmail(reg, { throwOnError: true });
        emailSent = true;
      } catch (mailErr) {
        emailSent = false;
        emailError = mailErr.message;
      }
    }
  };

  if (deferPostWork) {
    await emailTask();
    return {
      ok: true,
      statusCode: 200,
      id: reg.id,
      registration_id: reg.registration_id,
      status,
      accountCreated: newlyCreatedAccount,
      emailSent,
      emailError,
      volunteerUserId: status === 'Selected' ? volunteerUserId : null,
      cacheUserId: volunteerUserId || null
    };
  }

  const postJobs = [
    emailTask(),
    volunteerUserId ? invalidateUserCache(volunteerUserId) : Promise.resolve(),
    cacheDel('nss:public:legacy_claim_open'),
    cacheBumpVersions('applications', 'attendance', 'dash'),
    logAudit(
      'STATUS_UPDATE',
      actorUser.username || actorUser.email,
      `Updated ${reg.registration_id} (${reg.unit_number}) status to ${status}${
        newlyCreatedAccount ? ' [volunteer account created]' : ''
      }`
    ).catch(() => {})
  ];

  if (status === 'Selected' && volunteerUserId) {
    postJobs.push(
      notifyUsers({
        userIds: [volunteerUserId],
        category: 'registration',
        title: 'Welcome to PU NSS!',
        body: `Your NSS application (${reg.registration_id}) has been approved for ${reg.unit_number}.`,
        url: '/volunteer/dashboard',
        tag: `selected-${reg.registration_id}`
      }).catch((pushErr) => {
        console.error('Applicant Selection Push Error:', pushErr?.message || pushErr);
      })
    );
  }

  await Promise.allSettled(postJobs);

  return {
    ok: true,
    statusCode: 200,
    id: reg.id,
    registration_id: reg.registration_id,
    status,
    accountCreated: newlyCreatedAccount,
    emailSent,
    emailError
  };
}

exports.listApplicants = async (req, res) => {
  try {
    const unit = getEffectiveUnitFilter(req);
    const {
      statusFilter,
      excludeSelected,
      batch,
      department,
      course,
      year_of_study,
      gender,
      is_previous_volunteer,
      interested_in_media,
      interested_in_leadership,
      search,
      page = 1,
      limit = 15
    } = req.query;

    const result = await RegistrationModel.findAllFiltered({
      statusFilter,
      excludeSelected,
      batch,
      unit,
      department,
      course,
      year_of_study,
      gender,
      is_previous_volunteer,
      interested_in_media,
      interested_in_leadership,
      search,
      page,
      limit
    });

    return res.json({
      success: true,
      scopedUnit: req.scopedUnit,
      registrations: result.registrations,
      batches: result.batches || [],
      selectionStats: result.selectionStats,
      pagination: {
        currentPage: result.currentPage,
        totalPages: result.totalPages,
        totalCount: result.totalCount
      }
    });
  } catch (err) {
    console.error('List Applicants Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load applicants.' });
  }
};

exports.getApplicant = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }
    return res.json({ success: true, registration });
  } catch (err) {
    console.error('Get Applicant Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load applicant details.' });
  }
};

function parseArrayField(val, fallback = []) {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.map((v) => String(v).trim()).filter(Boolean) : [];
      } catch (e) {
        return [];
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return Array.isArray(fallback) ? fallback : [];
}

function parseBoolField(val) {
  return val === true || val === 'true' || val === '1' || val === 'on' || val === 1;
}

exports.createApplicant = async (req, res) => {
  try {
    const validation = await collectRegistrationValidation(req, { ignorePortalClosed: true });
    if (validation.errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: validation.errors[0].msg,
        errors: validation.errors
      });
    }

    if (req.scopedUnit && req.body.unit_number !== req.scopedUnit) {
      return res.status(403).json({
        success: false,
        error: `Coordinators can only add applicants belonging to ${req.scopedUnit}.`
      });
    }

    const { registrationId, registration: created } = await createRegistrationFromRequest(req, {
      attachSessionReceipt: false,
      auditActor: req.user.username || req.user.email
    });

    const wantsAutoSelect =
      req.body?.autoSelect === true ||
      req.body?.autoSelect === 'true' ||
      req.body?.autoSelect === '1' ||
      req.body?.autoSelect === 1;

    if (wantsAutoSelect && created?.id) {
      const loginUrl = `${req.protocol}://${req.get('host')}/login`;
      const selResult = await applySelectionStatusTransition({
        regId: created.id,
        status: 'Selected',
        actorUser: req.user,
        confirmOverride: true,
        loginUrl
      });
      if (!selResult.ok) {
        return res.status(selResult.statusCode || 400).json({
          success: false,
          error: selResult.error || 'Created record, but failed to activate volunteer account.'
        });
      }
      const updatedCreated = await RegistrationModel.findById(created.id, req.scopedUnit);
      await logAudit(
        'ADMIN_CREATE_VOLUNTEER',
        req.user.username || req.user.email,
        `Created & selected volunteer ${registrationId} (${req.body.unit_number})`
      ).catch(() => {});
      return res.status(201).json({
        success: true,
        selected: true,
        emailSent: selResult.emailSent,
        emailError: selResult.emailError,
        registration: updatedCreated || created
      });
    }

    await Promise.allSettled([
      cacheBumpVersions('applications', 'dash'),
      logAudit(
        'ADMIN_CREATE_REGISTRATION',
        req.user.username || req.user.email,
        `Created registration ${registrationId} (${req.body.unit_number})`
      )
    ]);

    return res.status(201).json({ success: true, registration: created });
  } catch (err) {
    console.error('Create Applicant Error:', err);
    const { statusCode, errorMessage } = mapRegistrationDuplicateError(err);
    return res.status(statusCode).json({ success: false, error: errorMessage });
  }
};

exports.updateApplicant = async (req, res) => {
  const { id } = req.params;
  const formData = req.body || {};

  try {
    const registration = await RegistrationModel.findById(id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }

    const targetDept = formData.department ? String(formData.department).trim() : registration.department;
    let assignedUnit = '';
    for (const [unit, depts] of Object.entries(constants.DEPARTMENT_UNIT_MAP)) {
      if (depts.includes(targetDept)) {
        assignedUnit = unit;
        break;
      }
    }
    if (!assignedUnit) {
      return res.status(400).json({
        success: false,
        error: 'Selected department does not belong to a valid NSS Unit.'
      });
    }

    if (req.scopedUnit && assignedUnit !== req.scopedUnit) {
      return res.status(403).json({
        success: false,
        error: `Coordinators cannot reassign an applicant outside ${req.scopedUnit}.`
      });
    }

    const rawNewAadhaar = formData.aadhaar_number ? String(formData.aadhaar_number).trim() : '';
    const isReplacingAadhaar = /^\d{12}$/.test(rawNewAadhaar);
    if (rawNewAadhaar && !rawNewAadhaar.startsWith('XXXX') && !isReplacingAadhaar) {
      return res.status(400).json({
        success: false,
        error: 'New Aadhaar Number must be 12 numeric digits (or leave blank to keep existing).'
      });
    }

    const cleanName = formData.applicant_name !== undefined
      ? String(formData.applicant_name).trim().toUpperCase()
      : registration.applicant_name;
    if (!cleanName) {
      return res.status(400).json({ success: false, error: 'Full Name is required.' });
    }

    const cleanUnivRegNo = formData.univ_reg_no !== undefined
      ? String(formData.univ_reg_no).trim().toUpperCase()
      : registration.univ_reg_no;
    if (!/^[A-Z0-9\/-]{4,30}$/.test(cleanUnivRegNo)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid Registration / Application Number.'
      });
    }

    const cleanEmail = formData.email !== undefined
      ? String(formData.email).trim().toLowerCase()
      : registration.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid Email Address.' });
    }

    const cleanContact = formData.contact_number !== undefined
      ? String(formData.contact_number).trim()
      : registration.contact_number;
    if (!/^[6-9]\d{9}$/.test(cleanContact)) {
      return res.status(400).json({
        success: false,
        error: 'Contact Number must be a valid 10-digit mobile number starting with 6, 7, 8, or 9.'
      });
    }

    const cleanAltContact = formData.alt_contact_number !== undefined
      ? (String(formData.alt_contact_number).trim() || null)
      : registration.alt_contact_number;
    if (cleanAltContact && !/^[6-9]\d{9}$/.test(cleanAltContact)) {
      return res.status(400).json({
        success: false,
        error: 'Alternate Contact Number must be a valid 10-digit mobile number starting with 6, 7, 8, or 9.'
      });
    }

    const cleanCourse = formData.course !== undefined ? String(formData.course).trim() : registration.course;
    if (!constants.COURSES.includes(cleanCourse)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Course / Programme.' });
    }

    const cleanYear = formData.year_of_study !== undefined
      ? String(formData.year_of_study).trim()
      : registration.year_of_study;
    if (!constants.YEAR_OF_STUDY.includes(cleanYear)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Year of Study.' });
    }

    const cleanGender = formData.gender !== undefined ? String(formData.gender).trim() : registration.gender;
    if (!cleanGender) {
      return res.status(400).json({ success: false, error: 'Gender is required.' });
    }

    const cleanDob = formData.dob !== undefined ? String(formData.dob).trim() : registration.dob;
    const cleanAge = formData.age !== undefined ? parseInt(formData.age, 10) : parseInt(registration.age, 10);
    if (!cleanDob || Number.isNaN(cleanAge) || cleanAge < 15 || cleanAge > 60) {
      return res.status(400).json({ success: false, error: 'Valid Date of Birth and Age (15-60) are required.' });
    }

    const cleanBlood = formData.blood_group !== undefined ? String(formData.blood_group).trim() : registration.blood_group;
    if (!constants.BLOOD_GROUPS.includes(cleanBlood)) {
      return res.status(400).json({ success: false, error: 'Please select a valid Blood Group.' });
    }

    const cleanState = formData.native_state !== undefined
      ? String(formData.native_state).trim()
      : registration.native_state;
    if (!cleanState) {
      return res.status(400).json({ success: false, error: 'Native State / UT is required.' });
    }

    const cleanPresentAddr = formData.present_address !== undefined
      ? String(formData.present_address).trim()
      : registration.present_address;
    const isSameAddr = formData.is_same_address !== undefined
      ? parseBoolField(formData.is_same_address)
      : Boolean(registration.is_same_address);
    const cleanPermAddr = isSameAddr
      ? cleanPresentAddr
      : (formData.permanent_address !== undefined
          ? String(formData.permanent_address).trim()
          : registration.permanent_address);
    if (!cleanPresentAddr || !cleanPermAddr) {
      return res.status(400).json({
        success: false,
        error: 'Present Address and Permanent Address are required.'
      });
    }

    const existingLangs = parseArrayField(registration.languages_spoken);
    const languages = formData.languages_spoken !== undefined
      ? parseArrayField(formData.languages_spoken)
      : existingLangs;
    if (languages.length === 0) {
      return res.status(400).json({ success: false, error: 'Please select at least one language spoken.' });
    }

    const prevVolunteer = formData.is_previous_volunteer !== undefined
      ? String(formData.is_previous_volunteer).trim()
      : (registration.is_previous_volunteer || 'No');
    const interestedMedia = formData.interested_in_media !== undefined
      ? String(formData.interested_in_media).trim()
      : (registration.interested_in_media || 'No');
    const existingMediaRoles = parseArrayField(registration.media_roles);
    const mediaRoles = interestedMedia === 'Yes'
      ? (formData.media_roles !== undefined ? parseArrayField(formData.media_roles) : existingMediaRoles)
      : [];
    const interestedLeadership = formData.interested_in_leadership !== undefined
      ? String(formData.interested_in_leadership).trim()
      : (registration.interested_in_leadership || 'No');

    let certificatePath = null;
    let certificateData = null;
    let certificateMime = null;
    if (req.file) {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      const ext = path.extname(req.file.originalname).toLowerCase();
      certificatePath = `cert-${uniqueSuffix}${ext}`;
      certificateData = req.file.buffer;
      certificateMime = req.file.detectedMimetype || req.file.mimetype;
    }

    const updatedData = {
      applicant_name: cleanName,
      univ_reg_no: cleanUnivRegNo,
      email: cleanEmail,
      contact_number: cleanContact,
      alt_contact_number: cleanAltContact,
      department: targetDept,
      course: cleanCourse,
      year_of_study: cleanYear,
      unit_number: assignedUnit,
      gender: cleanGender,
      dob: cleanDob,
      age: cleanAge,
      blood_group: cleanBlood,
      aadhaar_number: isReplacingAadhaar ? rawNewAadhaar : null,
      native_state: cleanState,
      present_address: cleanPresentAddr,
      permanent_address: cleanPermAddr,
      is_same_address: isSameAddr,
      languages_spoken: languages,
      is_previous_volunteer: prevVolunteer,
      interested_in_media: interestedMedia,
      media_roles: mediaRoles,
      extra_curricular_skills:
        formData.extra_curricular_skills !== undefined
          ? String(formData.extra_curricular_skills).trim() || null
          : registration.extra_curricular_skills,
      interested_in_leadership: interestedLeadership,
      certificate_path: certificatePath,
      certificate_data: certificateData,
      certificate_mimetype: certificateMime,
      clear_certificate: prevVolunteer === 'No' && !req.file
    };

    if (await RegistrationModel.findByUnivRegNo(updatedData.univ_reg_no, id)) {
      return res.status(409).json({
        success: false,
        error: 'A registration already exists with this Register / Application Number.'
      });
    }
    if (await RegistrationModel.findByEmail(updatedData.email, id)) {
      return res.status(409).json({
        success: false,
        error: 'A registration already exists with this Email Address.'
      });
    }
    if (updatedData.aadhaar_number && (await RegistrationModel.findByAadhaar(updatedData.aadhaar_number, id))) {
      return res.status(409).json({
        success: false,
        error: 'A registration already exists with this Aadhaar Number.'
      });
    }

    if (registration.volunteer_user_id) {
      const [conflictUsers] = await db.query(
        'SELECT id FROM users WHERE LOWER(email) = ? AND id != ? LIMIT 1',
        [updatedData.email, registration.volunteer_user_id]
      );
      if (conflictUsers.length > 0) {
        return res.status(409).json({
          success: false,
          error: `Email ${updatedData.email} already belongs to another portal user account.`
        });
      }
    }

    await RegistrationModel.update(id, updatedData);

    // Keep linked volunteer and user profile synchronized when applicant is already Selected
    if (registration.volunteer_id) {
      await db.query(
        'UPDATE volunteers SET unit_number = ?, department = ?, year_of_study = ? WHERE id = ?',
        [updatedData.unit_number, updatedData.department, updatedData.year_of_study, registration.volunteer_id]
      );
    }
    if (registration.volunteer_user_id) {
      await db.query(
        'UPDATE users SET name = ?, email = ?, unit_number = ? WHERE id = ?',
        [updatedData.applicant_name, updatedData.email, updatedData.unit_number, registration.volunteer_user_id]
      );
      await invalidateUserCache(registration.volunteer_user_id).catch(() => {});
    }

    await Promise.allSettled([
      cacheBumpVersions('applications', 'attendance', 'dash'),
      logAudit(
        'EDIT_REGISTRATION',
        req.user.username || req.user.email,
        `Updated registration ${registration.registration_id}`
      )
    ]);

    const updated = await RegistrationModel.findById(id, req.scopedUnit);
    return res.json({ success: true, registration: updated });
  } catch (err) {
    console.error('Update Applicant Error:', err);
    const { statusCode, errorMessage } = mapRegistrationDuplicateError(err);
    return res.status(statusCode).json({ success: false, error: errorMessage });
  }
};

exports.updateVolunteerAccountStatus = async (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({
      success: false,
      error: 'Account status must be either "active" or "inactive".'
    });
  }

  try {
    const registration = await RegistrationModel.findById(req.params.id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Volunteer not found.' });
    }
    if (!registration.volunteer_id || !registration.volunteer_user_id) {
      return res.status(400).json({
        success: false,
        error: 'This applicant does not have an activated volunteer login account yet.'
      });
    }

    await Promise.all([
      db.query("UPDATE users SET status = ? WHERE id = ? AND role = 'volunteer'", [
        status,
        registration.volunteer_user_id
      ]),
      db.query('UPDATE volunteers SET status = ? WHERE id = ?', [status, registration.volunteer_id])
    ]);

    const postJobs = [
      invalidateUserCache(registration.volunteer_user_id),
      cacheBumpVersions('applications', 'attendance', 'dash'),
      logAudit(
        'VOLUNTEER_ACCOUNT_STATUS',
        req.user.username || req.user.email,
        `${status === 'inactive' ? 'Disabled' : 'Enabled'} volunteer login for ${registration.registration_id} (${registration.unit_number})`
      ).catch(() => {})
    ];

    if (status === 'inactive') {
      postJobs.push(
        db
          .query("DELETE FROM session WHERE sess::jsonb->'user'->>'id' = ?", [
            String(registration.volunteer_user_id)
          ])
          .catch(() => {})
      );
    }

    await Promise.allSettled(postJobs);

    return res.json({
      success: true,
      accountStatus: status,
      volunteer_status: status,
      volunteer_user_status: status,
      message:
        status === 'inactive'
          ? `Disabled portal login for ${registration.applicant_name} (${registration.registration_id}).`
          : `Enabled portal login for ${registration.applicant_name} (${registration.registration_id}).`
    });
  } catch (err) {
    console.error('Update Volunteer Account Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update volunteer login status.' });
  }
};

exports.deleteApplicant = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }
    await RegistrationModel.hardDelete(req.params.id);
    const cleanupJobs = [
      cacheDel('nss:public:legacy_claim_open'),
      cacheBumpVersions('applications', 'attendance', 'dash'),
      logAudit(
        'DELETE_REGISTRATION',
        req.user.username || req.user.email,
        `Deleted registration ${registration.registration_id}`
      ).catch(() => {})
    ];
    if (registration.volunteer_user_id) {
      cleanupJobs.push(
        db.query("DELETE FROM users WHERE id = ? AND role = 'volunteer'", [
          registration.volunteer_user_id
        ]),
        db
          .query("DELETE FROM session WHERE sess::jsonb->'user'->>'id' = ?", [
            String(registration.volunteer_user_id)
          ])
          .catch(() => {}),
        invalidateUserCache(registration.volunteer_user_id)
      );
    }
    await Promise.allSettled(cleanupJobs);
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete Applicant Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete applicant.' });
  }
};

exports.updateStatus = async (req, res) => {
  const { status, confirmOverride = false } = req.body || {};
  if (!['Active', 'Selected', 'Rejected'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid status value.' });
  }

  try {
    const loginUrl = `${req.protocol}://${req.get('host')}/login`;
    const result = await applySelectionStatusTransition({
      regId: req.params.id,
      status,
      actorUser: req.user,
      confirmOverride: Boolean(confirmOverride),
      loginUrl
    });

    if (!result.ok) {
      return res.status(result.statusCode).json({
        success: false,
        requiresAdminConfirm: Boolean(result.requiresAdminConfirm),
        error: result.error
      });
    }

    return res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error('Update Applicant Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update applicant status.' });
  }
};

exports.bulkUpdateStatus = async (req, res) => {
  const { ids, status, confirmOverride = false } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Please select at least one applicant.' });
  }
  if (!['Active', 'Selected', 'Rejected'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid status value.' });
  }

  const loginUrl = `${req.protocol}://${req.get('host')}/login`;
  const results = [];
  let succeeded = 0;
  let failed = 0;
  let emailFailures = 0;
  const cacheUserIds = new Set();
  const notifyUserIds = new Set();
  const succeededRegCodes = [];

  const CONCURRENCY = 5;
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    const chunk = ids.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      chunk.map(async (rawId) => {
        try {
          const r = await applySelectionStatusTransition({
            regId: rawId,
            status,
            actorUser: req.user,
            confirmOverride: Boolean(confirmOverride),
            loginUrl,
            deferPostWork: true
          });
          return { rawId, r };
        } catch (err) {
          return { rawId, r: { ok: false, error: err.message } };
        }
      })
    );

    for (const { rawId, r } of settled) {
      results.push({ id: rawId, ...r });
      if (r.ok) {
        succeeded++;
        if (r.emailSent === false) emailFailures++;
        if (r.registration_id) succeededRegCodes.push(r.registration_id);
        if (r.cacheUserId) cacheUserIds.add(r.cacheUserId);
        if (r.deactivatedUserId) cacheUserIds.add(r.deactivatedUserId);
        if (r.volunteerUserId) notifyUserIds.add(r.volunteerUserId);
      } else {
        failed++;
      }
    }
  }

  if (succeeded > 0) {
    const postJobs = [
      cacheDel('nss:public:legacy_claim_open'),
      cacheBumpVersions('applications', 'attendance', 'dash'),
      ...Array.from(cacheUserIds).map((uid) => invalidateUserCache(uid)),
      logAudit(
        'BULK_STATUS_UPDATE',
        req.user.username || req.user.email,
        `Bulk updated ${succeeded}/${ids.length} applicant(s) to ${status}`
      ).catch(() => {})
    ];

    if (status === 'Selected' && notifyUserIds.size > 0) {
      postJobs.push(
        notifyUsers({
          userIds: Array.from(notifyUserIds),
          category: 'registration',
          title: 'Welcome to PU NSS!',
          body: 'Your NSS volunteer application has been approved. Sign in to view your dashboard and upcoming events.',
          url: '/volunteer/dashboard',
          tag: `selected-bulk-${Date.now()}`
        }).catch((pushErr) => {
          console.error('Bulk Selection Push Error:', pushErr?.message || pushErr);
        })
      );
    }

    await Promise.allSettled(postJobs);
  }

  return res.json({
    success: true,
    processed: ids.length,
    succeeded,
    failed,
    emailFailures,
    results: results.map(({ volunteerUserId, cacheUserId, deactivatedUserId, ...pub }) => pub)
  });
};

exports.resendCredentials = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }

    const volunteer = await VolunteerModel.findByRegistrationId(registration.id);
    if (!volunteer) {
      return res.status(400).json({
        success: false,
        error: 'Volunteer account does not exist yet. Select the applicant first.'
      });
    }

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    await db.query(
      'UPDATE users SET password_hash = ?, must_change_password = TRUE, status = ? WHERE id = ?',
      [passwordHash, 'active', volunteer.user_id]
    );
    await db.query("UPDATE volunteers SET status = 'active' WHERE id = ?", [volunteer.id]);
    await invalidateUserCache(volunteer.user_id).catch(() => {});

    const loginUrl = `${req.protocol}://${req.get('host')}/login`;
    let emailSent = false;
    let emailError = null;
    try {
      await sendSelectionApprovalEmail(registration, { tempPassword, loginUrl, throwOnError: true });
      emailSent = true;
      await VolunteerModel.markCredentialsEmailSent(volunteer.id, true);
    } catch (mailErr) {
      emailSent = false;
      emailError = mailErr.message;
      await VolunteerModel.markCredentialsEmailSent(volunteer.id, false);
    }

    await logAudit(
      'RESEND_VOLUNTEER_CREDENTIALS',
      req.user.username || req.user.email,
      `Reissued credentials for ${registration.registration_id} (emailSent=${emailSent})`
    );

    return res.json({
      success: true,
      emailSent,
      emailError,
      message: emailSent
        ? 'New temporary password generated and emailed to the volunteer.'
        : `Temporary password generated, but email delivery failed (${emailError}).`
    });
  } catch (err) {
    console.error('Resend Credentials Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to resend volunteer credentials.' });
  }
};

exports.downloadPdf = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }
    const isInline = req.query.inline === 'true' || req.query.inline === '1';
    generateRegistrationPDF(registration, res, isInline ? 'inline' : 'attachment');
    await logAudit(
      'DOWNLOAD_PDF',
      req.user.username || req.user.email,
      `Downloaded PDF for ${registration.registration_id}`
    );
  } catch (err) {
    console.error('Applicant PDF Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate PDF.' });
  }
};

exports.downloadCertificate = async (req, res) => {
  try {
    let sql =
      'SELECT registration_id, certificate_path, certificate_data, certificate_mimetype FROM registrations WHERE id = ?';
    const params = [req.params.id];
    if (req.scopedUnit) {
      sql += ' AND unit_number = ?';
      params.push(req.scopedUnit);
    }
    sql += ' LIMIT 1';

    const [rows] = await db.query(sql, params);
    if (rows.length === 0 || !rows[0].certificate_data) {
      return res.status(404).json({ success: false, error: 'Certificate not found.' });
    }

    res.setHeader('Content-Type', rows[0].certificate_mimetype || 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${rows[0].certificate_path || 'certificate.pdf'}"`
    );
    return res.send(rows[0].certificate_data);
  } catch (err) {
    console.error('Download Certificate Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load certificate.' });
  }
};

exports.exportExcel = async (req, res) => {
  try {
    const unit = getEffectiveUnitFilter(req) || null;
    const type = (req.query.type || 'all').toLowerCase();

    if (type === 'selected') {
      const rows = await RegistrationModel.getSelectedForExport(unit);
      await exportSelectedRegistrationsToExcel(rows, res, unit);
    } else if (type === 'rejected') {
      const rows = await RegistrationModel.getRejectedForExport(unit);
      await exportRejectedRegistrationsToExcel(rows, res, unit);
    } else if (type === 'active') {
      const rows = await RegistrationModel.getActiveForExport(unit);
      await exportActiveRegistrationsToExcel(rows, res, unit);
    } else {
      const rows = await RegistrationModel.getAllForExport(unit);
      await exportRegistrationsToExcel(rows, res);
    }

    try {
      await logAudit(
        'EXPORT_EXCEL',
        req.user.username || req.user.email,
        `Exported ${type} applicants Excel${unit ? ` (${unit})` : ''}`
      );
    } catch (e) {}
  } catch (err) {
    console.error('Export Applicants Excel Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to export Excel.' });
  }
};

exports.getPortalSettings = async (req, res) => {
  try {
    const [acceptingRegistrations, requiredHoursRaw, registrationStartYear, legacyRows] = await Promise.all([
      SettingsModel.isAcceptingRegistrations(),
      SettingsModel.getSetting('required_hours', '120'),
      SettingsModel.getRegistrationStartYear(),
      db.pool.query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE lv.claimed_at IS NULL AND r.id IS NULL)::int AS unclaimed,
           COUNT(*) FILTER (WHERE (lv.claimed_at IS NOT NULL OR r.id IS NOT NULL) AND COALESCE(r.status, 'Active') = 'Active')::int AS pending,
           COUNT(*) FILTER (WHERE r.status = 'Selected')::int AS approved
         FROM legacy_volunteers lv
         LEFT JOIN registrations r ON r.registration_id = lv.uid`
      ).catch(() => ({ rows: [{ total: 0, unclaimed: 0, pending: 0, approved: 0 }] }))
    ]);
    const leg = legacyRows.rows[0] || { total: 0, unclaimed: 0, pending: 0, approved: 0 };
    const total = Number(leg.total || 0);
    const unclaimed = Number(leg.unclaimed || 0);
    const pending = Number(leg.pending || 0);
    const approved = Number(leg.approved || 0);
    const registrationBatch = computeVolunteerBatch(registrationStartYear, false);

    return res.json({
      success: true,
      acceptingRegistrations,
      requiredHours: parseInt(requiredHoursRaw, 10) || 120,
      registrationStartYear,
      registrationBatch,
      legacySummary: {
        total,
        unclaimed,
        pending,
        approved,
        allClaimed: total > 0 && unclaimed === 0,
        allCompleted: total > 0 && unclaimed === 0 && pending === 0
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load portal settings.' });
  }
};

exports.updateRegistrationYear = async (req, res) => {
  try {
    const parsedYear = parseInt(String(req.body?.registrationStartYear ?? '').trim(), 10);
    if (!Number.isInteger(parsedYear) || parsedYear < 2020 || parsedYear > 2099) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid 4-digit start year between 2020 and 2099.'
      });
    }

    await SettingsModel.setRegistrationStartYear(parsedYear);
    const registrationBatch = computeVolunteerBatch(parsedYear, false);

    await Promise.allSettled([
      cacheDel('nss:public:registration_year'),
      cacheBumpVersion('applications'),
      cacheBumpVersion('dash')
    ]);

    await logAudit(
      'PORTAL_BATCH_YEAR_CHANGE',
      req.user?.username || req.user?.email || 'ADMIN',
      `Registration intake year updated to ${parsedYear} (Batch ${registrationBatch})`
    ).catch(() => {});

    return res.json({
      success: true,
      registrationStartYear: parsedYear,
      registrationBatch,
      message: `Registration intake set to ${parsedYear} (Batch ${registrationBatch}).`
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to update registration intake year.' });
  }
};

exports.updateAcceptingRegistrations = async (req, res) => {
  try {
    const { acceptingRegistrations } = req.body || {};
    const boolVal =
      acceptingRegistrations === true ||
      acceptingRegistrations === 'true' ||
      acceptingRegistrations === '1' ||
      acceptingRegistrations === 'open';
    await SettingsModel.setAcceptingRegistrations(boolVal);
    await cacheDel('nss:public:accepting_regs').catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await logAudit(
      'PORTAL_STATUS_CHANGE',
      req.user.username || req.user.email,
      `Registration portal status changed to: ${boolVal ? 'OPEN' : 'CLOSED'}`
    );
    return res.json({ success: true, acceptingRegistrations: boolVal });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to update portal status.' });
  }
};

exports.provisionVolunteerForRegistration = provisionVolunteerForRegistration;
exports.applySelectionStatusTransition = applySelectionStatusTransition;
