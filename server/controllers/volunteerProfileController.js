const db = require('../config/database');
const QRCode = require('qrcode');
const VolunteerModel = require('../models/volunteerModel');
const { maskAadhaar } = require('../utils/crypto');
const { MEDIA_ROLES } = require('../config/constants');
const { logAudit } = require('../utils/auditLogger');
const { generateVolunteerIdCardPdfBuffer } = require('../utils/idCardPdfGenerator');

exports.getProfile = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT v.id AS volunteer_id, v.total_hours, v.status AS volunteer_status,
              u.id AS user_id, u.name, u.email,
              r.registration_id AS reg_code, r.univ_reg_no, r.unit_number,
              r.department, r.course, r.year_of_study, r.contact_number,
              r.alt_contact_number, r.gender, r.blood_group, r.native_state,
              r.present_address, r.permanent_address, r.aadhaar_last4,
              r.interested_in_media, r.media_roles, r.extra_curricular_skills,
              r.interested_in_leadership
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.user_id = ?
       LIMIT 1`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const row = rows[0];
    let mediaRoles = row.media_roles;
    if (typeof mediaRoles === 'string') {
      try {
        mediaRoles = JSON.parse(mediaRoles);
      } catch (e) {
        mediaRoles = [];
      }
    }

    return res.json({
      success: true,
      mediaRoleOptions: MEDIA_ROLES,
      profile: {
        ...row,
        media_roles: Array.isArray(mediaRoles) ? mediaRoles : [],
        total_hours: parseFloat(row.total_hours || 0),
        aadhaar_masked: maskAadhaar({ aadhaar_last4: row.aadhaar_last4 })
      }
    });
  } catch (err) {
    console.error('Get Volunteer Profile Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load profile.' });
  }
};

exports.getMyIdCardQr = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer || !volunteer.reg_code) {
      return res.status(404).send('Volunteer ID not found.');
    }
    const origin = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${origin}/verify-volunteer/${encodeURIComponent(volunteer.reg_code)}`;
    const pngBuffer = await QRCode.toBuffer(verifyUrl, { width: 220, margin: 1 });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.send(pngBuffer);
  } catch (err) {
    console.error('Get ID Card QR Error:', err);
    return res.status(500).send('Failed to generate QR code.');
  }
};

exports.downloadMyIdCardPdf = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT v.id AS volunteer_id, v.status AS volunteer_status,
              u.name, u.email,
              r.registration_id AS reg_code, r.univ_reg_no, r.unit_number,
              r.department, r.course, r.year_of_study, r.contact_number, r.blood_group
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE v.user_id = ?
       LIMIT 1`,
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }
    const vol = rows[0];
    const origin = `${req.protocol}://${req.get('host')}`;
    const verifyUrl = `${origin}/verify-volunteer/${encodeURIComponent(vol.reg_code)}`;
    const pdfBuffer = await generateVolunteerIdCardPdfBuffer(vol, verifyUrl);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="NSS_ID_Card_${vol.reg_code}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('Download ID Card PDF Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate ID card PDF.' });
  }
};

exports.verifyPublicVolunteerId = async (req, res) => {
  const regCode = String(req.params.regCode || '').trim().toUpperCase();
  if (!regCode) {
    return res.status(400).json({ success: false, error: 'Registration ID is required.' });
  }
  try {
    const [rows] = await db.query(
      `SELECT u.name, v.status AS volunteer_status,
              r.registration_id AS reg_code, r.unit_number, r.department,
              r.course, r.year_of_study, r.blood_group, r.created_at
       FROM volunteers v
       JOIN users u ON u.id = v.user_id
       JOIN registrations r ON r.id = v.registration_id
       WHERE UPPER(r.registration_id) = ?
       LIMIT 1`,
      [regCode]
    );
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        valid: false,
        error: 'No active NSS volunteer found matching this ID.'
      });
    }
    return res.json({ success: true, valid: true, volunteer: rows[0] });
  } catch (err) {
    console.error('Verify Volunteer ID Error:', err);
    return res.status(500).json({ success: false, error: 'Verification lookup failed.' });
  }
};

exports.updateProfile = async (req, res) => {
  const {
    contact_number,
    alt_contact_number,
    present_address,
    permanent_address,
    extra_curricular_skills,
    interested_in_media,
    media_roles,
    interested_in_leadership
  } = req.body || {};

  if (!contact_number || !/^[6-9]\d{9}$/.test(String(contact_number).trim())) {
    return res.status(400).json({
      success: false,
      error: 'Contact Number must be a valid 10-digit mobile number starting with 6-9.'
    });
  }

  if (alt_contact_number && !/^[6-9]\d{9}$/.test(String(alt_contact_number).trim())) {
    return res.status(400).json({
      success: false,
      error: 'Alternate Contact Number must be a valid 10-digit mobile number starting with 6-9.'
    });
  }

  if (!present_address || !String(present_address).trim() || !permanent_address || !String(permanent_address).trim()) {
    return res.status(400).json({
      success: false,
      error: 'Present and Permanent addresses are required.'
    });
  }

  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const mediaFlag = interested_in_media === 'Yes' ? 'Yes' : 'No';
    const rolesArr = mediaFlag === 'Yes' && Array.isArray(media_roles) ? media_roles : [];
    const leadFlag = interested_in_leadership === 'Yes' ? 'Yes' : 'No';

    await db.query(
      `UPDATE registrations
       SET contact_number = ?, alt_contact_number = ?, present_address = ?, permanent_address = ?,
           extra_curricular_skills = ?, interested_in_media = ?, media_roles = ?,
           interested_in_leadership = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        String(contact_number).trim(),
        alt_contact_number ? String(alt_contact_number).trim() : null,
        String(present_address).trim(),
        String(permanent_address).trim(),
        extra_curricular_skills ? String(extra_curricular_skills).trim() : null,
        mediaFlag,
        JSON.stringify(rolesArr),
        leadFlag,
        volunteer.registration_id
      ]
    );

    await logAudit('VOLUNTEER_PROFILE_UPDATE', req.user.email, 'Volunteer updated profile details');
    const { invalidateUserCache } = require('../config/redis');
    const { bumpSyncVersion } = require('../utils/syncState');
    await invalidateUserCache(req.user.id).catch(() => {});
    await bumpSyncVersion().catch(() => {});
    return exports.getProfile(req, res);
  } catch (err) {
    console.error('Update Volunteer Profile Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update profile.' });
  }
};
