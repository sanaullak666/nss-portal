const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const UserModel = require('../models/userModel');
const { UNITS } = require('../config/constants');
const { logAudit } = require('../utils/auditLogger');
const { sendCoordinatorCredentialsEmail } = require('../utils/emailService');
const { cacheBumpVersion, invalidateUserCache } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

function generateTemporaryPassword() {
  return `${crypto.randomBytes(5).toString('hex')}Aa1!`;
}

function formatCoordinator(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.username,
    position: row.position || null,
    role: row.role,
    unit_number: row.unit_number,
    status: row.status,
    must_change_password: row.must_change_password,
    last_login: row.last_login,
    created_at: row.created_at
  };
}

function validateCoordinatorPayload(body, { validateStatus = false, defaultStatus = 'active' } = {}) {
  const { name, email, username, position, unit_number, status } = body || {};

  if (!name || !String(name).trim() || !email || !String(email).trim() || !unit_number) {
    return { error: 'Name, Email, and NSS Unit are required.' };
  }

  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { error: 'Please enter a valid email address.' };
  }

  if (!UNITS.includes(unit_number)) {
    return { error: `Invalid NSS Unit. Must be one of: ${UNITS.join(', ')}.` };
  }

  const cleanStatus = status || defaultStatus;
  if (validateStatus && !['active', 'inactive'].includes(cleanStatus)) {
    return { error: 'Status must be active or inactive.' };
  }

  const cleanUsername = username && String(username).trim() ? String(username).trim() : null;
  const cleanPosition = position && String(position).trim() ? String(position).trim().slice(0, 120) : null;

  return {
    cleanName: String(name).trim(),
    cleanEmail,
    cleanUsername,
    cleanPosition,
    unit_number,
    cleanStatus
  };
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
  const validated = validateCoordinatorPayload(req.body);
  if (validated.error) {
    return res.status(400).json({ success: false, error: validated.error });
  }

  const { cleanName, cleanEmail, cleanUsername, cleanPosition, unit_number } = validated;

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
      name: cleanName,
      email: cleanEmail,
      username: cleanUsername,
      position: cleanPosition,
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

    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});

    return res.status(201).json({
      success: true,
      emailSent,
      emailError,
      temporaryPassword: emailSent ? undefined : tempPassword,
      coordinator: formatCoordinator(coordinator)
    });
  } catch (err) {
    console.error('Create Coordinator Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to create coordinator account.' });
  }
};

exports.updateCoordinator = async (req, res) => {
  const { id } = req.params;

  try {
    const target = await UserModel.findById(id);
    if (!target || target.role !== 'coordinator') {
      return res.status(404).json({ success: false, error: 'Coordinator not found.' });
    }

    const validated = validateCoordinatorPayload(req.body, {
      validateStatus: true,
      defaultStatus: target.status
    });
    if (validated.error) {
      return res.status(400).json({ success: false, error: validated.error });
    }

    const { cleanName, cleanEmail, cleanUsername, cleanPosition, unit_number, cleanStatus } = validated;

    const existingByEmail = await UserModel.findByEmail(cleanEmail);
    if (existingByEmail && Number(existingByEmail.id) !== Number(target.id)) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists.'
      });
    }

    if (cleanUsername) {
      const existingByUsername = await UserModel.findByIdentifier(cleanUsername);
      if (existingByUsername && Number(existingByUsername.id) !== Number(target.id)) {
        return res.status(409).json({
          success: false,
          error: 'An account with this username already exists.'
        });
      }
    }

    await UserModel.updateCoordinator(target.id, {
      name: cleanName,
      email: cleanEmail,
      username: cleanUsername,
      position: cleanPosition,
      unit_number,
      status: cleanStatus
    });

    const updated = await UserModel.findById(target.id);
    await invalidateUserCache(target.id).catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    try {
      await logAudit(
        'UPDATE_COORDINATOR',
        req.user.username || req.user.email,
        `Updated coordinator #${target.id} (${updated.email}, ${updated.unit_number}, status=${updated.status})`
      );
    } catch (e) {}

    return res.json({ success: true, coordinator: formatCoordinator(updated) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        success: false,
        error: 'An account with this email or username already exists.'
      });
    }
    console.error('Update Coordinator Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update coordinator.' });
  }
};

exports.deleteCoordinator = async (req, res) => {
  const { id } = req.params;

  try {
    const target = await UserModel.findById(id);
    if (!target || target.role !== 'coordinator') {
      return res.status(404).json({ success: false, error: 'Coordinator not found.' });
    }

    await UserModel.deleteCoordinator(target.id);
    await invalidateUserCache(target.id).catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
    try {
      await logAudit(
        'DELETE_COORDINATOR',
        req.user.username || req.user.email,
        `Deleted coordinator #${target.id} (${target.email}, ${target.unit_number})`
      );
    } catch (e) {}

    return res.json({ success: true });
  } catch (err) {
    console.error('Delete Coordinator Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete coordinator.' });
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
    await invalidateUserCache(id).catch(() => {});
    await cacheBumpVersion('dash').catch(() => {});
    await bumpSyncVersion().catch(() => {});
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
    await invalidateUserCache(target.id).catch(() => {});
    await bumpSyncVersion().catch(() => {});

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
