const path = require('path');
const RegistrationModel = require('../models/registrationModel');
const SettingsModel = require('../models/settingsModel');
const constants = require('../config/constants');
const { generateRegistrationId } = require('../utils/helpers');
const { logAudit } = require('../utils/auditLogger');

function parseListField(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [trimmed];
      } catch (e) {}
    }
    return trimmed ? [trimmed] : [];
  }
  return [];
}

function resolveUnitForDepartment(department, explicitUnit) {
  if (explicitUnit && constants.UNITS.includes(explicitUnit)) {
    return explicitUnit;
  }
  for (const [unit, depts] of Object.entries(constants.DEPARTMENT_UNIT_MAP)) {
    if (depts.includes(department)) {
      return unit;
    }
  }
  return null;
}

async function createRegistrationFromRequest(req) {
  const formData = req.body || {};
  const certificateFile = req.file;

  const assignedUnit = resolveUnitForDepartment(formData.department, formData.unit_number);
  if (!assignedUnit) {
    const err = new Error('Selected department does not belong to a valid NSS Unit.');
    err.statusCode = 400;
    err.param = 'department';
    throw err;
  }

  const languages = parseListField(formData.languages_spoken);
  const mediaRoles = parseListField(formData.media_roles);

  let certificatePath = null;
  let certificateData = null;
  let certificateMime = null;

  if (certificateFile) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(certificateFile.originalname).toLowerCase();
    certificatePath = `cert-${uniqueSuffix}${ext}`;
    certificateData = certificateFile.buffer;
    certificateMime = certificateFile.detectedMimetype || certificateFile.mimetype;
  }

  const registrationId = await generateRegistrationId(assignedUnit);

  const registrationData = {
    registration_id: registrationId,
    unit_number: assignedUnit,
    department: formData.department,
    course: formData.course,
    year_of_study: formData.year_of_study,
    applicant_name: formData.applicant_name.trim().toUpperCase(),
    univ_reg_no: formData.univ_reg_no.trim().toUpperCase(),
    email: formData.email.trim().toLowerCase(),
    contact_number: formData.contact_number.trim(),
    alt_contact_number: formData.alt_contact_number ? formData.alt_contact_number.trim() : null,
    gender: formData.gender,
    dob: formData.dob,
    age: parseInt(formData.age, 10) || 0,
    blood_group: formData.blood_group,
    aadhaar_number: formData.aadhaar_number.trim(),
    native_state: formData.native_state.trim(),
    present_address: formData.present_address.trim(),
    permanent_address: formData.permanent_address.trim(),
    is_same_address:
      formData.is_same_address === 'on' ||
      formData.is_same_address === '1' ||
      formData.is_same_address === 'true' ||
      formData.is_same_address === true,
    languages_spoken: languages,
    is_previous_volunteer: formData.is_previous_volunteer,
    certificate_path: certificatePath,
    certificate_data: certificateData,
    certificate_mimetype: certificateMime,
    interested_in_media: formData.interested_in_media || 'No',
    media_roles: formData.interested_in_media === 'Yes' ? mediaRoles : [],
    extra_curricular_skills: formData.extra_curricular_skills ? formData.extra_curricular_skills.trim() : null,
    interested_in_leadership: formData.interested_in_leadership || 'No',
    declaration_accepted:
      formData.declaration_accepted === 'on' ||
      formData.declaration_accepted === '1' ||
      formData.declaration_accepted === 'true' ||
      formData.declaration_accepted === true
  };

  await RegistrationModel.create(registrationData);

  if (req.session) {
    req.session.verifiedStudentRegId = registrationId;
    if (certificatePath) {
      req.session.verifiedCertificates = req.session.verifiedCertificates || [];
      if (!req.session.verifiedCertificates.includes(certificatePath)) {
        req.session.verifiedCertificates.push(certificatePath);
      }
    }
  }

  try {
    await logAudit('REGISTRATION', 'STUDENT', `New volunteer registered with ID: ${registrationId}`);
  } catch (aErr) {}

  return { registrationId, assignedUnit };
}

function mapRegistrationDuplicateError(err) {
  let errorMessage = 'An error occurred while saving your registration. Please try again.';
  let statusCode = 500;
  if (err && (err.code === '23505' || err.code === 'ER_DUP_ENTRY')) {
    statusCode = 409;
    const msg = err.detail || err.sqlMessage || err.message || '';
    if (msg.includes('univ_reg_no')) {
      errorMessage = 'A registration already exists with this Register / Application Number.';
    } else if (msg.includes('aadhaar_number') || msg.includes('aadhaar_hash')) {
      errorMessage = 'A registration already exists with this Aadhaar Number.';
    } else if (msg.includes('email')) {
      errorMessage = 'A registration already exists with this Email Address.';
    } else {
      errorMessage = 'A registration already exists with these details.';
    }
  } else if (err && err.statusCode) {
    statusCode = err.statusCode;
    errorMessage = err.message;
  }
  return { statusCode, errorMessage };
}

exports.createRegistrationFromRequest = createRegistrationFromRequest;
exports.mapRegistrationDuplicateError = mapRegistrationDuplicateError;

exports.renderForm = async (req, res) => {
  const acceptingRegistrations = await SettingsModel.isAcceptingRegistrations();
  res.render('index', {
    title: 'Pondicherry University - NSS Volunteer Registration 2026',
    constants,
    csrfToken: req.csrfToken ? req.csrfToken() : '',
    errors: [],
    error: null,
    success: null,
    formData: {},
    acceptingRegistrations
  });
};

exports.handleRegistration = async (req, res) => {
  const acceptingRegistrations = await SettingsModel.isAcceptingRegistrations();
  if (!acceptingRegistrations) {
    return res.render('index', {
      title: 'Pondicherry University - NSS Volunteer Registration 2026',
      constants,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      errors: [{ param: 'form', msg: 'Volunteer registration is currently closed. New responses are not being accepted.' }],
      error: 'Volunteer registration is currently closed. New responses are not being accepted.',
      success: null,
      formData: req.body || {},
      acceptingRegistrations: false
    });
  }

  try {
    const { registrationId } = await createRegistrationFromRequest(req);
    res.redirect(`/success/${registrationId}`);
  } catch (err) {
    console.error('Registration Processing Error:', err);
    const { errorMessage } = mapRegistrationDuplicateError(err);

    res.render('index', {
      title: 'Pondicherry University - NSS Volunteer Registration 2026',
      constants,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      errors: [{ param: err.param || 'form', msg: errorMessage }],
      error: errorMessage,
      success: null,
      formData: req.body || {},
      acceptingRegistrations: true
    });
  }
};

exports.renderSuccess = async (req, res) => {
  const { registrationId } = req.params;

  try {
    const registration = await RegistrationModel.findByRegistrationId(registrationId);

    if (!registration) {
      return res.status(404).render('404');
    }

    if (req.session) {
      req.session.verifiedStudentRegId = registration.registration_id;
    }

    res.render('success', {
      title: 'Registration Successful - PU NSS Portal',
      registration
    });
  } catch (err) {
    console.error('Success Render Error:', err);
    res.redirect('/');
  }
};
