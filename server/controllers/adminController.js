const RegistrationModel = require('../models/registrationModel');
const AdminModel = require('../models/adminModel');
const SettingsModel = require('../models/settingsModel');
const bcrypt = require('bcryptjs');
const { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES } = require('../config/constants');

const { 
  exportRegistrationsToExcel, 
  exportSelectedRegistrationsToExcel,
  exportRejectedRegistrationsToExcel,
  exportActiveRegistrationsToExcel
} = require('../utils/excelExporter');
const { generateRegistrationPDF } = require('../utils/pdfGenerator');
const { logAudit } = require('../utils/auditLogger');
const { sendSelectionApprovalEmail } = require('../utils/emailService');

exports.renderDashboard = async (req, res) => {
  try {
    const data = await RegistrationModel.getDashboardStats();
    const isAccepting = await SettingsModel.isAcceptingRegistrations();
    const successMsg = req.query.msg || null;
    const errorMsg = req.query.error || null;

    res.render('admin/dashboard', {
      title: 'Admin Analytics & Dashboard - PU NSS Portal',
      admin: req.session.admin,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      stats: data.stats || {},
      chartData: data.chartData || {},
      recentRegistrations: data.recentRegistrations || [],
      selectionStats: data.selectionStats || {},
      acceptingRegistrations: isAccepting,
      successMsg,
      errorMsg
    });
  } catch (err) {
    console.error('Dashboard Render Error:', err);
    res.status(500).render('500');
  }
};

exports.getLiveDashboardStats = async (req, res) => {
  try {
    const data = await RegistrationModel.getDashboardStats();
    const isAccepting = await SettingsModel.isAcceptingRegistrations();
    res.json({
      success: true,
      stats: data.stats || {},
      chartData: data.chartData || {},
      recentRegistrations: data.recentRegistrations || [],
      selectionStats: data.selectionStats || {},
      acceptingRegistrations: isAccepting
    });
  } catch (err) {
    console.error('Live Stats API Error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
};

exports.renderRegistrationsList = async (req, res) => {
  const { statusFilter, unit, department, course, year_of_study, gender, is_previous_volunteer, interested_in_media, search, page = 1 } = req.query;

  try {
    const result = await RegistrationModel.findAllFiltered({
      statusFilter, unit, department, course, year_of_study, gender, is_previous_volunteer, interested_in_media, search, page, limit: 15
    });

    res.render('admin/registrations', {
      title: 'Manage Student Registrations - PU NSS Portal',
      admin: req.session.admin,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      registrations: result.registrations,
      pagination: {
        currentPage: result.currentPage,
        totalPages: result.totalPages,
        totalCount: result.totalCount
      },
      filters: {
        statusFilter: statusFilter || '',
        unit: unit || '',
        department: department || '',
        course: course || '',
        year_of_study: year_of_study || '',
        gender: gender || '',
        is_previous_volunteer: is_previous_volunteer || '',
        interested_in_media: interested_in_media || '',
        search: search || ''
      },
      UNITS,
      DEPARTMENTS,
      COURSES,
      YEAR_OF_STUDY
    });
  } catch (err) {
    console.error('Registrations List Render Error:', err);
    res.status(500).render('500');
  }
};

exports.renderRegistrationView = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id);
    if (!registration) return res.status(404).render('404');

    res.render('admin/registration-view', {
      title: `View Profile - ${registration.applicant_name}`,
      admin: req.session.admin,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      registration
    });
  } catch (err) {
    console.error('View Registration Error:', err);
    res.status(500).render('500');
  }
};

exports.renderRegistrationEdit = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id);
    if (!registration) return res.status(404).render('404');

    res.render('admin/registration-edit', {
      title: `Edit Registration - ${registration.applicant_name}`,
      admin: req.session.admin,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      registration,
      constants: { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES },
      error: null
    });
  } catch (err) {
    console.error('Edit Registration Render Error:', err);
    res.status(500).render('500');
  }
};

exports.handleRegistrationEdit = async (req, res) => {
  const { id } = req.params;
  const formData = req.body || {};

  try {
    const registration = await RegistrationModel.findById(id);
    if (!registration) return res.status(404).render('404');

    // Auto-map department to unit
    let assignedUnit = formData.unit_number;
    for (const [unit, depts] of Object.entries(DEPARTMENT_UNIT_MAP)) {
      if (depts.includes(formData.department)) {
        assignedUnit = unit;
        break;
      }
    }

    let languages = formData.languages_spoken || [];
    if (typeof languages === 'string') languages = [languages];

    let mediaRoles = formData.media_roles || [];
    if (typeof mediaRoles === 'string') mediaRoles = [mediaRoles];

    const rawNewAadhaar = formData.aadhaar_number ? formData.aadhaar_number.trim() : '';
    const isReplacingAadhaar = /^\d{12}$/.test(rawNewAadhaar);
    if (rawNewAadhaar && !rawNewAadhaar.startsWith('XXXX') && !isReplacingAadhaar) {
      return res.render('admin/registration-edit', {
        title: `Edit Registration - ${registration.applicant_name}`,
        admin: req.session.admin,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        registration: { ...registration, ...formData },
        constants: { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES },
        error: 'New Aadhaar Number must contain exactly 12 numeric digits (or leave blank to keep existing).'
      });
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
      unit_number: assignedUnit || registration.unit_number,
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
      media_roles: formData.interested_in_media === 'Yes' ? mediaRoles : (formData.interested_in_media === 'No' ? [] : (registration.media_roles || [])),
      extra_curricular_skills: formData.extra_curricular_skills ? formData.extra_curricular_skills.trim() : null,
      interested_in_leadership: formData.interested_in_leadership || registration.interested_in_leadership || 'No'
    };

    const existingRegNo = await RegistrationModel.findByUnivRegNo(updatedData.univ_reg_no, id);
    if (existingRegNo) {
      return res.render('admin/registration-edit', {
        title: `Edit Registration - ${registration.applicant_name}`,
        admin: req.session.admin,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        registration: { ...registration, ...updatedData },
        constants: { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES },
        error: 'A registration already exists with this Register / Application Number.'
      });
    }

    const existingEmail = await RegistrationModel.findByEmail(updatedData.email, id);
    if (existingEmail) {
      return res.render('admin/registration-edit', {
        title: `Edit Registration - ${registration.applicant_name}`,
        admin: req.session.admin,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        registration: { ...registration, ...updatedData },
        constants: { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES },
        error: 'A registration already exists with this Email Address.'
      });
    }

    if (updatedData.aadhaar_number) {
      const existingAadhaar = await RegistrationModel.findByAadhaar(updatedData.aadhaar_number, id);
      if (existingAadhaar) {
        return res.render('admin/registration-edit', {
          title: `Edit Registration - ${registration.applicant_name}`,
          admin: req.session.admin,
          csrfToken: req.csrfToken ? req.csrfToken() : '',
          registration: { ...registration, ...updatedData, aadhaar_number: registration.aadhaar_number },
          constants: { UNITS, DEPARTMENTS, DEPARTMENT_UNIT_MAP, COURSES, YEAR_OF_STUDY, BLOOD_GROUPS, NATIVE_STATES, INDIAN_LANGUAGES, MEDIA_ROLES },
          error: 'A registration already exists with this Aadhaar Number.'
        });
      }
    }

    await RegistrationModel.update(id, updatedData);
    await logAudit('EDIT_REGISTRATION', req.session.admin ? req.session.admin.username : 'Admin', `Updated registration ID: ${registration.registration_id}`);

    res.redirect(`/admin/registrations/${id}`);
  } catch (err) {
    console.error('Update Registration Error:', err);
    res.status(500).render('500');
  }
};

exports.deleteRegistration = async (req, res) => {
  const { id } = req.params;
  try {
    const registration = await RegistrationModel.findById(id);
    if (!registration) return res.status(404).render('404');

    await RegistrationModel.hardDelete(id);
    await logAudit('DELETE_REGISTRATION', req.session.admin ? req.session.admin.username : 'Admin', `Hard deleted registration ID: ${registration.registration_id}`);

    res.redirect('/admin/registrations');
  } catch (err) {
    console.error('Delete Registration Error:', err);
    res.status(500).render('500');
  }
};

exports.exportExcel = async (req, res) => {
  try {
    const registrations = await RegistrationModel.getAllForExport();
    await exportRegistrationsToExcel(registrations, res);
    await logAudit('EXPORT_EXCEL', req.session.admin ? req.session.admin.username : 'Admin', `Exported ${registrations.length} registrations to Excel`);
  } catch (err) {
    console.error('Excel Export Error:', err);
    res.status(500).render('500');
  }
};

exports.downloadPDF = async (req, res) => {
  try {
    const registration = await RegistrationModel.findById(req.params.id);
    if (!registration) return res.status(404).render('404');

    const isInline = req.query.inline === 'true' || req.query.inline === '1';
    generateRegistrationPDF(registration, res, isInline ? 'inline' : 'attachment');
    await logAudit('DOWNLOAD_PDF', req.session.admin ? req.session.admin.username : 'Admin', `Downloaded PDF for registration ID: ${registration.registration_id}`);
  } catch (err) {
    console.error('PDF Download Error:', err);
    res.status(500).render('500');
  }
};

// --- DIRECT ADMIN CHANGE PASSWORD (INSIDE DASHBOARD) ---

exports.renderChangePassword = (req, res) => {
  const isForced = req.query.forced === '1' || (req.session.admin && req.session.admin.mustChangePassword);
  res.render('admin/change-password', {
    title: 'Change Password - PU NSS Portal',
    admin: req.session.admin,
    csrfToken: req.csrfToken ? req.csrfToken() : '',
    error: isForced ? 'Password change required: please update your temporary/default password before accessing the portal.' : null,
    success: null
  });
};

exports.handleChangePassword = async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body || {};
  const adminSession = req.session.admin;

  if (!current_password || !new_password || !confirm_password) {
    return res.render('admin/change-password', {
      title: 'Change Password - PU NSS Portal',
      admin: adminSession,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      error: 'Please fill in all fields (Current Password, New Password, Confirm Password).',
      success: null
    });
  }

  const isStrongPassword = new_password.length >= 8 && /[A-Z]/.test(new_password) && /[a-z]/.test(new_password) && /[0-9]/.test(new_password);
  if (!isStrongPassword) {
    return res.render('admin/change-password', {
      title: 'Change Password - PU NSS Portal',
      admin: adminSession,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      error: 'New password must be at least 8 characters long and contain uppercase letters, lowercase letters, and numbers.',
      success: null
    });
  }

  if (new_password !== confirm_password) {
    return res.render('admin/change-password', {
      title: 'Change Password - PU NSS Portal',
      admin: adminSession,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      error: 'New password and confirm password do not match.',
      success: null
    });
  }

  try {
    const adminRecord = await AdminModel.findById(adminSession.id) || await AdminModel.findByUsernameOrEmail(adminSession.username);
    if (!adminRecord) {
      return res.render('admin/change-password', {
        title: 'Change Password - PU NSS Portal',
        admin: adminSession,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        error: 'Admin account record not found.',
        success: null
      });
    }

    const hashToCompare = adminRecord.password_hash || adminRecord.password;
    const isMatch = await bcrypt.compare(current_password, hashToCompare);

    if (!isMatch) {
      return res.render('admin/change-password', {
        title: 'Change Password - PU NSS Portal',
        admin: adminSession,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        error: 'Current password is incorrect. Please try again.',
        success: null
      });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await AdminModel.updatePassword(adminRecord.id, newHash);
    if (req.session && req.session.admin) {
      req.session.admin.mustChangePassword = false;
    }

    try {
      await logAudit('PASSWORD_CHANGE_DIRECT', adminSession.username, 'Admin password changed directly from dashboard');
    } catch (e) {}

    req.session.save(() => {
      res.render('admin/change-password', {
        title: 'Change Password - PU NSS Portal',
        admin: req.session.admin,
        csrfToken: req.csrfToken ? req.csrfToken() : '',
        error: null,
        success: 'Your password has been changed successfully!'
      });
    });

  } catch (err) {
    console.error('Change Password Error:', err);
    res.render('admin/change-password', {
      title: 'Change Password - PU NSS Portal',
      admin: adminSession,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      error: 'Failed to update password. Please try again.',
      success: null
    });
  }
};

exports.renderSelectionPage = async (req, res) => {
  const { selectionStatus, unit, department, course, search, page = 1 } = req.query;

  try {
    const result = await RegistrationModel.findForSelectionFiltered({
      selectionStatus, unit, department, course, search, page, limit: 15
    });

    res.render('admin/selection', {
      title: 'Volunteer Selection Process - PU NSS Portal',
      admin: req.session.admin,
      csrfToken: req.csrfToken ? req.csrfToken() : '',
      registrations: result.registrations,
      selectionStats: result.selectionStats,
      pagination: {
        currentPage: result.currentPage,
        totalPages: result.totalPages,
        totalCount: result.totalCount
      },
      filters: {
        selectionStatus: selectionStatus || 'All',
        unit: unit || '',
        department: department || '',
        course: course || '',
        search: search || ''
      },
      constants: { UNITS, DEPARTMENTS, COURSES }
    });
  } catch (err) {
    console.error('Render Selection Page Error:', err);
    res.status(500).render('500');
  }
};

exports.updateVolunteerStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const success = await RegistrationModel.updateStatus(id, status);
    if (!success) {
      if (req.xhr || req.headers.accept?.includes('json')) {
        return res.status(400).json({ success: false, message: 'Failed to update status' });
      }
    }
    
    try {
      await logAudit('STATUS_UPDATE', req.session.admin ? req.session.admin.username : 'admin', `Updated registration ID ${id} status to ${status}`);
    } catch (e) {}

    // If student is approved (Selected), trigger approval email notification in background
    if (status === 'Selected') {
      RegistrationModel.findById(id).then(student => {
        if (student && student.email) {
          sendSelectionApprovalEmail(student).catch(err => {
            console.error('[APPROVAL EMAIL BACKEND ERROR]', err);
          });
        }
      }).catch(err => {
        console.error('[FETCH STUDENT FOR EMAIL ERROR]', err);
      });
    }

    if (req.xhr || req.headers.accept?.includes('json')) {
      return res.json({ success: true, status });
    }

    const redirectUrl = req.get('Referrer') || '/admin/selection';
    res.redirect(redirectUrl);
  } catch (err) {
    console.error('Update Status Error:', err);
    if (req.xhr || req.headers.accept?.includes('json')) {
      return res.status(500).json({ success: false, error: err.message });
    }
    res.status(500).render('500');
  }
};

exports.exportSelectedToExcel = async (req, res) => {
  try {
    const { unit, status } = req.query;
    if (status === 'Rejected') {
      return exports.exportRejectedToExcel(req, res);
    }
    if (status === 'Active') {
      return exports.exportActiveToExcel(req, res);
    }
    const selectedStudents = await RegistrationModel.getSelectedForExport(unit);
    await exportSelectedRegistrationsToExcel(selectedStudents, res, unit);

    try {
      await logAudit('EXCEL_EXPORT_SELECTED', req.session.admin ? req.session.admin.username : 'admin', `Exported ${selectedStudents.length} selected volunteers to Excel${unit ? ` (${unit})` : ''}`);
    } catch (e) {}
  } catch (err) {
    console.error('Export Selected Excel Error:', err);
    res.status(500).send('Failed to export selected registrations to Excel');
  }
};

exports.exportRejectedToExcel = async (req, res) => {
  try {
    const { unit } = req.query;
    const rejectedStudents = await RegistrationModel.getRejectedForExport(unit);
    await exportRejectedRegistrationsToExcel(rejectedStudents, res, unit);

    try {
      await logAudit('EXCEL_EXPORT_REJECTED', req.session.admin ? req.session.admin.username : 'admin', `Exported ${rejectedStudents.length} rejected applicants to Excel${unit ? ` (${unit})` : ''}`);
    } catch (e) {}
  } catch (err) {
    console.error('Export Rejected Excel Error:', err);
    res.status(500).send('Failed to export rejected registrations to Excel');
  }
};

exports.exportActiveToExcel = async (req, res) => {
  try {
    const { unit } = req.query;
    const activeStudents = await RegistrationModel.getActiveForExport(unit);
    await exportActiveRegistrationsToExcel(activeStudents, res, unit);

    try {
      await logAudit('EXCEL_EXPORT_ACTIVE', req.session.admin ? req.session.admin.username : 'admin', `Exported ${activeStudents.length} active/under-review volunteers to Excel${unit ? ` (${unit})` : ''}`);
    } catch (e) {}
  } catch (err) {
    console.error('Export Active Excel Error:', err);
    res.status(500).send('Failed to export active registrations to Excel');
  }
};

exports.updatePortalStatusForm = async (req, res) => {
  try {
    const { status } = req.body;
    const isAccepting = (status === 'open' || status === 'true' || status === '1');

    await SettingsModel.setAcceptingRegistrations(isAccepting);

    const adminUser = (req.session && req.session.admin && req.session.admin.username) ? req.session.admin.username : 'admin';
    try {
      await logAudit(
        'PORTAL_STATUS_CHANGE',
        adminUser,
        `Registration portal status changed to: ${isAccepting ? 'OPEN (Accepting Responses)' : 'CLOSED (Responses Paused)'}`
      );
    } catch (e) {}

    const message = isAccepting 
      ? 'Registration portal status updated: OPEN (Accepting Responses)'
      : 'Registration portal status updated: CLOSED (Responses Stopped)';

    res.redirect('/admin/dashboard?msg=' + encodeURIComponent(message));
  } catch (err) {
    console.error('Update Portal Status Form Error:', err.message);
    res.redirect('/admin/dashboard?error=' + encodeURIComponent('Failed to update portal status.'));
  }
};




