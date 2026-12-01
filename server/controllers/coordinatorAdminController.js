const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const UserModel = require('../models/userModel');
const { UNITS } = require('../config/constants');
const { logAudit } = require('../utils/auditLogger');
const { sendCoordinatorCredentialsEmail } = require('../utils/emailService');

function generateTemporaryPassword() {
  return `${crypto.randomBytes(5).toString('hex')}Aa1!`;
}

exports.listCoordinators = async (req, res) => {
  try {
    const coordinators = await UserModel.listCoordinators();
    return res.json({ success: true, coordinators });
  } catch (err) {
    console.error('List Coordinators Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load coordinators.' });
  }
};

exports.createCoordinator = async (req, res) => {
  const { name, email, username, unit_number } = req.body || {};

  if (!name || !email || !unit_number) {
    return res.status(400).json({
      success: false,
      error: 'Name, Email, and NSS Unit are required.'
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }

  if (!UNITS.includes(unit_number)) {
    return res.status(400).json({
      success: false,
      error: `Invalid NSS Unit. Must be one of: ${UNITS.join(', ')}.`
    });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanUsername = username && username.trim() ? username.trim() : null;

  try {
    const existingByEmail = await UserModel.findByEmail(cleanEmail);
    if (existingByEmail) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists.'
      });
    }

    if (cleanUsername) {
      const existingByUsername = await UserModel.findByIdentifier(cleanUsername);
      if (existingByUsername) {
        return res.status(409).json({
          success: false,
          error: 'An account with this username already exists.'
        });
      }
    }

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    const newId = await UserModel.create({
      name: name.trim(),
      email: cleanEmail,
      username: cleanUsername,
      password_hash: passwordHash,
      role: 'coordinator',
      unit_number,
      status: 'active',
      must_change_password: true
    });

    const coordinator = await UserModel.findById(newId);
    const loginUrl = `${req.protocol}://${req.get('host')}/login`;

    let emailSent = false;
    let emailError = null;
    try {
      await sendCoordinatorCredentialsEmail({
        name: coordinator.name,
        email: coordinator.email,
        username: coordinator.username,
        unitNumber: coordinator.unit_number,
        tempPassword,
        loginUrl
      });
      emailSent = true;
    } catch (mailErr) {
      emailError = mailErr.message;
      console.error('Coordinator Credentials Email Error:', mailErr.message);
    }

    try {
      await logAudit(
        'CREATE_COORDINATOR',
        req.user.username || req.user.email,
        `Created coordinator ${coordinator.email} for ${coordinator.unit_number} (emailSent=${emailSent})`
      );
    } catch (e) {}

    return res.status(201).json({
      success: true,
      emailSent,
      emailError,
      temporaryPassword: emailSent ? undefined : tempPassword,
      coordinator: {
        id: coordinator.id,
        name: coordinator.name,
        email: coordinator.email,
        username: coordinator.username,
        role: coordinator.role,
        unit_number: coordinator.unit_number,
        status: coordinator.status,
        must_change_password: coordinator.must_change_password,
        created_at: coordinator.created_at
      }
    });
  } catch (err) {
    console.error('Create Coordinator Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create coordinator account.' });
  }
};

exports.updateCoordinatorStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!['active', 'inactive'].includes(status)) {
    return res.status(400).json({ success: false, error: 'Status must be active or inactive.' });
  }

  try {
    const target = await UserModel.findById(id);
    if (!target || target.role !== 'coordinator') {
      return res.status(404).json({ success: false, error: 'Coordinator not found.' });
    }

    await UserModel.updateStatus(id, status);
    try {
      await logAudit(
        'COORDINATOR_STATUS_UPDATE',
        req.user.username || req.user.email,
        `Set coordinator ${target.email} status to ${status}`
      );
    } catch (e) {}

    return res.json({ success: true, status });
  } catch (err) {
    console.error('Update Coordinator Status Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update coordinator status.' });
  }
};

exports.resetCoordinatorPassword = async (req, res) => {
  const { id } = req.params;

  try {
    const target = await UserModel.findById(id);
    if (!target || target.role !== 'coordinator') {
      return res.status(404).json({ success: false, error: 'Coordinator not found.' });
    }

    const tempPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    await UserModel.setTempPassword(target.id, passwordHash);

    const loginUrl = `${req.protocol}://${req.get('host')}/login`;
    let emailSent = false;
    let emailError = null;
    try {
      await sendCoordinatorCredentialsEmail({
        name: target.name,
        email: target.email,
        username: target.username,
        unitNumber: target.unit_number,
        tempPassword,
        loginUrl
      });
      emailSent = true;
    } catch (mailErr) {
      emailError = mailErr.message;
      console.error('Reset Coordinator Email Error:', mailErr.message);
    }

    try {
      await logAudit(
        'RESET_COORDINATOR_PASSWORD',
        req.user.username || req.user.email,
        `Reset password for coordinator ${target.email} (emailSent=${emailSent})`
      );
    } catch (e) {}

    return res.json({
      success: true,
      emailSent,
      emailError,
      temporaryPassword: emailSent ? undefined : tempPassword,
      message: emailSent
        ? 'Temporary password generated and emailed to the coordinator.'
        : 'Temporary password generated, but email delivery failed.'
    });
  } catch (err) {
    console.error('Reset Coordinator Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset coordinator password.' });
  }
};
