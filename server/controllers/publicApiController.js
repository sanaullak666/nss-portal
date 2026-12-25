const db = require('../config/database');
const constants = require('../config/constants');
const { computeVolunteerBatch } = require('../utils/helpers');
const RegistrationModel = require('../models/registrationModel');
const SettingsModel = require('../models/settingsModel');
const { generateRegistrationPDF } = require('../utils/pdfGenerator');
const { issueCsrfToken } = require('../middleware/csrfMiddleware');
const {
  createRegistrationFromRequest,
  mapRegistrationDuplicateError
} = require('./registrationController');
const NotificationModel = require('../models/notificationModel');
const { notifyUsers } = require('../services/pushService');
const { cacheGetOrSet } = require('../config/redis');
const { bumpSyncVersion, getSyncVersion } = require('../utils/syncState');

function formatDateLocalYYYYMMDD(dateVal) {
  if (!dateVal) return '';
  if (dateVal instanceof Date) {
    const y = dateVal.getFullYear();
    const m = String(dateVal.getMonth() + 1).padStart(2, '0');
    const d = String(dateVal.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(dateVal).slice(0, 10);
}

exports.getCsrfToken = (req, res) => {
  const csrfToken = issueCsrfToken(req, res);
  return res.json({ csrfToken });
};

exports.getConstants = async (req, res) => {
  try {
    const syncVer = await getSyncVersion();
    const [acceptingRegistrations, registrationStartYear, legacyClaimOpen] = await Promise.all([
      cacheGetOrSet(`nss:public:sv${syncVer}:accepting_regs`, 60, () =>
        SettingsModel.isAcceptingRegistrations()
      ),
      cacheGetOrSet(`nss:public:sv${syncVer}:registration_year`, 20, () =>
        SettingsModel.getRegistrationStartYear()
      ),
      cacheGetOrSet(`nss:public:sv${syncVer}:legacy_claim_open`, 20, async () => {
        try {
          const { rows } = await db.pool.query(
            `SELECT COUNT(*) FILTER (WHERE lv.claimed_at IS NULL AND r.id IS NULL)::int AS unclaimed
             FROM legacy_volunteers lv
             LEFT JOIN registrations r ON r.registration_id = lv.uid`
          );
          return Number(rows[0]?.unclaimed || 0) > 0;
        } catch (e) {
          return false;
        }
      })
    ]);
    const registrationBatch = computeVolunteerBatch(registrationStartYear, false);
    return res.json({
      success: true,
      constants,
      acceptingRegistrations,
      registrationStartYear,
      registrationBatch,
      legacyClaimOpen
    });
  } catch (err) {
    console.error('API Constants Error:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to load portal constants.' });
  }
};

exports.register = async (req, res) => {
  try {
    const { registrationId, assignedUnit } = await createRegistrationFromRequest(req);
    const { cacheBumpVersion } = require('../config/redis');
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    const registration = await RegistrationModel.findByRegistrationId(registrationId);

    try {
      const [adminIds, leaderIds] = await Promise.all([
        NotificationModel.getAdminUserIds(),
        NotificationModel.getUnitLeaderUserIds(assignedUnit)
      ]);
      const applicantName = registration?.applicant_name || 'A student';
      if (leaderIds.length > 0) {
        await notifyUsers({
          userIds: leaderIds,
          category: 'registration',
          title: `New Volunteer Application (${assignedUnit})`,
          body: `${applicantName} applied for NSS (${registrationId}). Review under Unit Applicants.`,
          url: '/coordinator/applicants',
          dedupKey: `reg-leader-${registrationId}`,
          tag: `reg-${registrationId}`
        });
      }
      if (adminIds.length > 0) {
        await notifyUsers({
          userIds: adminIds,
          category: 'registration',
          title: `New Volunteer Application (${assignedUnit})`,
          body: `${applicantName} registered (${registrationId}).`,
          url: '/admin/applicants',
          dedupKey: `reg-admin-${registrationId}`,
          tag: `reg-${registrationId}`
        });
      }
    } catch (pushErr) {
      console.error('Registration Push Error:', pushErr.message);
    }

    const payload = {
      success: true,
      registrationId,
      unitNumber: assignedUnit,
      registration: registration
        ? {
            registration_id: registration.registration_id,
            applicant_name: registration.applicant_name,
            unit_number: registration.unit_number,
            department: registration.department,
            course: registration.course,
            year_of_study: registration.year_of_study,
            status: registration.status,
            created_at: registration.created_at
          }
        : null
    };

    if (req.session) {
      return req.session.save(() => res.status(201).json(payload));
    }
    return res.status(201).json(payload);
  } catch (err) {
    console.error('API Registration Error:', err);
    const { statusCode, errorMessage } = mapRegistrationDuplicateError(err);
    return res.status(statusCode).json({
      success: false,
      error: errorMessage,
      errors: [{ param: err.param || 'form', msg: errorMessage }]
    });
  }
};

exports.getRegistrationSummary = async (req, res) => {
  try {
    const registration = await RegistrationModel.findByRegistrationId(req.params.id);
    if (!registration) {
      return res.status(404).json({ success: false, error: 'Registration not found.' });
    }

    const canDownloadPdf = Boolean(
      req.session &&
        (req.session.admin ||
          req.session.user ||
          req.session.verifiedStudentRegId === registration.registration_id)
    );

    return res.json({
      success: true,
      canDownloadPdf,
      registration: {
        registration_id: registration.registration_id,
        applicant_name: registration.applicant_name,
        unit_number: registration.unit_number,
        department: registration.department,
        course: registration.course,
        year_of_study: registration.year_of_study,
        status: registration.status,
        created_at: registration.created_at
      }
    });
  } catch (err) {
    console.error('API Get Registration Error:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to retrieve registration.' });
  }
};

exports.trackRegistration = async (req, res) => {
  const { query, verifyDob, verifyEmail } = req.body || {};
  const cleanQuery = query ? String(query).trim() : '';

  if (!cleanQuery) {
    return res.status(400).json({
      success: false,
      error: 'Please enter your Registration ID, University Register Number, Email, Mobile, or Aadhaar Number.'
    });
  }

  try {
    const registration = await RegistrationModel.searchActive(cleanQuery);
    if (!registration) {
      return res.status(404).json({
        success: false,
        error: 'No active registration record found matching your input.'
      });
    }

    const dobInput = verifyDob ? String(verifyDob).trim() : '';
    const emailInput = verifyEmail ? String(verifyEmail).trim().toLowerCase() : '';

    // Single-factor lookup: expose only status + unit (no PII) until second identifier verified
    if (!dobInput && !emailInput) {
      return res.json({
        success: true,
        verified: false,
        requiresSecondFactor: true,
        summary: {
          registration_id: registration.registration_id,
          unit_number: registration.unit_number,
          status: registration.status
        }
      });
    }

    const storedDob = formatDateLocalYYYYMMDD(registration.dob);
    const storedEmail = (registration.email || '').trim().toLowerCase();

    const dobMatches = Boolean(dobInput && storedDob && dobInput === storedDob);
    const emailMatches = Boolean(emailInput && storedEmail && emailInput === storedEmail);

    if (!dobMatches && !emailMatches) {
      return res.status(403).json({
        success: false,
        verified: false,
        requiresSecondFactor: true,
        summary: {
          registration_id: registration.registration_id,
          unit_number: registration.unit_number,
          status: registration.status
        },
        error: 'Verification failed. Date of Birth or Registered Email does not match this application.'
      });
    }

    if (req.session) {
      req.session.verifiedStudentRegId = registration.registration_id;
      req.session.verifiedCertificates = req.session.verifiedCertificates || [];
      if (
        registration.certificate_path &&
        !req.session.verifiedCertificates.includes(registration.certificate_path)
      ) {
        req.session.verifiedCertificates.push(registration.certificate_path);
      }
    }

    const payload = {
      success: true,
      verified: true,
      requiresSecondFactor: false,
      registration: {
        registration_id: registration.registration_id,
        applicant_name: registration.applicant_name,
        unit_number: registration.unit_number,
        univ_reg_no: registration.univ_reg_no,
        course: registration.course,
        department: registration.department,
        year_of_study: registration.year_of_study,
        status: registration.status,
        aadhaar_masked: registration.aadhaar_masked,
        created_at: registration.created_at
      }
    };

    if (req.session) {
      return req.session.save(() => res.json(payload));
    }
    return res.json(payload);
  } catch (err) {
    console.error('API Tracking Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to search registration status.' });
  }
};

exports.downloadTrackedPdf = async (req, res) => {
  const cleanId = req.params.registrationId ? req.params.registrationId.trim() : '';

  try {
    let registration = await RegistrationModel.findByRegistrationId(cleanId);
    if (!registration) {
      registration = await RegistrationModel.searchActive(cleanId);
    }

    if (!registration || !['Active', 'Selected', 'Rejected'].includes(registration.status)) {
      return res.status(404).json({ success: false, error: 'Registration record not found.' });
    }

    const isPrivileged = Boolean(
      req.session &&
        (req.session.admin ||
          (req.session.user && ['admin', 'coordinator'].includes(req.session.user.role)))
    );
    const isOwnerStudent = Boolean(
      req.session && req.session.verifiedStudentRegId === registration.registration_id
    );

    if (!isPrivileged && !isOwnerStudent) {
      return res.status(403).json({
        success: false,
        error: 'Please verify your application on the Track Registration page before downloading your receipt.'
      });
    }

    generateRegistrationPDF(registration, res);
  } catch (err) {
    console.error('API PDF Download Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate registration receipt PDF.' });
  }
};
