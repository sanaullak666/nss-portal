const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/database');
const RegistrationModel = require('../models/registrationModel');
const VolunteerModel = require('../models/volunteerModel');
const SettingsModel = require('../models/settingsModel');
const { DEPARTMENT_UNIT_MAP } = require('../config/constants');
const { generateRegistrationPDF } = require('../utils/pdfGenerator');
const {
  exportRegistrationsToExcel,
  exportSelectedRegistrationsToExcel,
  exportRejectedRegistrationsToExcel,
  exportActiveRegistrationsToExcel
} = require('../utils/excelExporter');
const { logAudit } = require('../utils/auditLogger');
const { sendSelectionApprovalEmail, sendRejectionEmail } = require('../utils/emailService');

function generateTemporaryPassword() {
  return `${crypto.randomBytes(5).toString('hex')}Aa1!`;
}

function getEffectiveUnitFilter(req) {
  if (req.scopedUnit) return req.scopedUnit;
  return req.query.unit || '';
}

async function applySelectionStatusTransition({ regId, status, actorUser, confirmOverride, loginUrl }) {
  const client = await db.pool.connect();
  let reg = null;
  let volunteerId = null;
  let tempPassword = null;
  let newlyCreatedAccount = false;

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

    if (actorUser.role === 'coordinator' && reg.unit_number !== actorUser.unit_number) {
      await client.query('ROLLBACK');
      return { ok: false, statusCode: 403, error: 'Access denied: applicant belongs to another NSS Unit.' };
    }

    const { rows: volRows } = await client.query(
      'SELECT * FROM volunteers WHERE registration_id = $1 FOR UPDATE',
      [reg.id]
    );
    const existingVol = volRows[0] || null;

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

      try {
        await logAudit(
          'ADMIN_OVERRIDE_VOLUNTEER_STATUS',
          actorUser.username || actorUser.email,
          `Admin overrode ${reg.registration_id} status to ${status} and deactivated volunteer account`
        );
      } catch (e) {}

      return { ok: true, statusCode: 200, id: reg.id, registration_id: reg.registration_id, status, emailSent: null };
    }

    if (status === 'Selected') {
      if (!existingVol) {
        const cleanEmail = reg.email.trim().toLowerCase();
        const { rows: userRows } = await client.query(
          'SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1',
          [cleanEmail]
        );

        let userId;
        if (userRows.length > 0) {
          const existingUser = userRows[0];
          if (existingUser.role !== 'volunteer') {
            await client.query('ROLLBACK');
            return {
              ok: false,
              statusCode: 409,
              error: `Email ${cleanEmail} already belongs to a ${existingUser.role} account.`
            };
          }
          userId = existingUser.id;
          await client.query("UPDATE users SET status = 'active' WHERE id = $1", [userId]);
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

        const { rows: createdVol } = await client.query(
          `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, total_hours, status, credentials_email_sent)
           VALUES ($1, $2, $3, $4, $5, 0, 'active', FALSE)
           ON CONFLICT (registration_id) DO NOTHING
           RETURNING id`,
          [userId, reg.id, reg.unit_number, reg.department, reg.year_of_study]
        );
        volunteerId = createdVol[0]?.id || null;
      } else {
        volunteerId = existingVol.id;
        await client.query("UPDATE volunteers SET status = 'active' WHERE id = $1", [existingVol.id]);
        await client.query("UPDATE users SET status = 'active' WHERE id = $1", [existingVol.user_id]);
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

  // Send emails AFTER transaction commit so account creation is never lost on SMTP error
  let emailSent = null;
  let emailError = null;

  if (status === 'Selected' && newlyCreatedAccount && tempPassword) {
    try {
      await sendSelectionApprovalEmail(reg, { tempPassword, loginUrl, throwOnError: true });
      emailSent = true;
      if (volunteerId) {
        await VolunteerModel.markCredentialsEmailSent(volunteerId, true);
      }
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

  try {
    await logAudit(
      'STATUS_UPDATE',
      actorUser.username || actorUser.email,
      `Updated ${reg.registration_id} (${reg.unit_number}) status to ${status}${
        newlyCreatedAccount ? ' [volunteer account created]' : ''
      }`
    );
  } catch (e) {}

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

exports.updateApplicant = async (req, res) => {
  const { id } = req.params;
  const formData = req.body || {};

  try {
    const registration = await RegistrationModel.findById(id, req.scopedUnit);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }

    let assignedUnit = registration.unit_number;
    if (formData.department) {
      for (const [unit, depts] of Object.entries(DEPARTMENT_UNIT_MAP)) {
        if (depts.includes(formData.department)) {
          assignedUnit = unit;
          break;
        }
      }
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

    let languages = formData.languages_spoken ?? registration.languages_spoken;
    if (typeof languages === 'string' && !languages.trim().startsWith('[')) {
      languages = [languages];
    }

    let mediaRoles = formData.media_roles ?? registration.media_roles;
    if (typeof mediaRoles === 'string' && !mediaRoles.trim().startsWith('[')) {
      mediaRoles = [mediaRoles];
    }

    const updatedData = {
      applicant_name: formData.applicant_name ? formData.applicant_name.trim().toUpperCase() : registration.applicant_name,
      univ_reg_no: formData.univ_reg_no ? formData.univ_reg_no.trim().toUpperCase() : registration.univ_reg_no,
      email: formData.email ? formData.email.trim().toLowerCase() : registration.email,
      contact_number: formData.contact_number ? formData.contact_number.trim() : registration.contact_number,
      alt_contact_number: formData.alt_contact_number ? formData.alt_contact_number.trim() : null,
      department: formData.department || registration.department,
      course: formData.course || registration.course,
      year_of_study: formData.year_of_study || registration.year_of_study,
      unit_number: assignedUnit,
      gender: formData.gender || registration.gender,
      dob: formData.dob || registration.dob,
      age: parseInt(formData.age, 10) || registration.age,
      blood_group: formData.blood_group || registration.blood_group,
      aadhaar_number: isReplacingAadhaar ? rawNewAadhaar : null,
      native_state: formData.native_state || registration.native_state,
      present_address: formData.present_address ? formData.present_address.trim() : registration.present_address,
      permanent_address: formData.permanent_address ? formData.permanent_address.trim() : registration.permanent_address,
      languages_spoken: languages,
      is_previous_volunteer: formData.is_previous_volunteer || registration.is_previous_volunteer || 'No',
      interested_in_media: formData.interested_in_media || registration.interested_in_media || 'No',
      media_roles: (formData.interested_in_media || registration.interested_in_media) === 'Yes' ? mediaRoles : [],
      extra_curricular_skills:
        formData.extra_curricular_skills !== undefined
          ? formData.extra_curricular_skills
          : registration.extra_curricular_skills,
      interested_in_leadership: formData.interested_in_leadership || registration.interested_in_leadership || 'No'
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

    await RegistrationModel.update(id, updatedData);
    await logAudit(
      'EDIT_REGISTRATION',
      req.user.username || req.user.email,
      `Updated registration ${registration.registration_id}`
    );

    const updated = await RegistrationModel.findById(id, req.scopedUnit);
    return res.json({ success: true, registration: updated });
  } catch (err) {
    console.error('Update Applicant Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update applicant.' });
  }
};

exports.deleteApplicant = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Applicant not found.' });
    }
    await RegistrationModel.hardDelete(req.params.id);
    await logAudit(
      'DELETE_REGISTRATION',
      req.user.username || req.user.email,
      `Deleted registration ${registration.registration_id}`
    );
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

  for (const rawId of ids) {
    try {
      const r = await applySelectionStatusTransition({
        regId: rawId,
        status,
        actorUser: req.user,
        confirmOverride: Boolean(confirmOverride),
        loginUrl
      });
      results.push({ id: rawId, ...r });
      if (r.ok) {
        succeeded++;
        if (r.emailSent === false) emailFailures++;
      } else {
        failed++;
      }
    } catch (err) {
      failed++;
      results.push({ id: rawId, ok: false, error: err.message });
    }
  }

  return res.json({
    success: true,
    processed: ids.length,
    succeeded,
    failed,
    emailFailures,
    results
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
    const acceptingRegistrations = await SettingsModel.isAcceptingRegistrations();
    const requiredHoursRaw = await SettingsModel.getSetting('required_hours', '120');
    return res.json({
      success: true,
      acceptingRegistrations,
      requiredHours: parseInt(requiredHoursRaw, 10) || 120
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Failed to load portal settings.' });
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
