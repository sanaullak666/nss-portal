let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  nodemailer = null;
}

/**
 * Send OTP Email for Admin Password Change
 * @param {string} toEmail 
 * @param {string} otpCode 
 */
async function sendOTPEmail(toEmail, otpCode) {
  try {
    require('dotenv').config();
  } catch (e) {}

  console.log(`\n==================================================`);
  console.log(`[PU NSS PORTAL] OTP GENERATED FOR ADMIN PASSWORD CHANGE`);
  console.log(`Recipient Email: ${toEmail}`);
  console.log(`OTP Code: ${otpCode}`);
  console.log(`Validity: 10 Minutes`);
  console.log(`==================================================\n`);

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass) {
    throw new Error('Gmail App Password (GMAIL_PASS) is not configured.');
  }

  if (!nodemailer) {
    throw new Error('Nodemailer package is not installed.');
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #002B49; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0;">Pondicherry University - NSS Portal</h2>
        <p style="margin: 5px 0 0 0; font-size: 0.9rem;">Admin Password Reset Request</p>
      </div>
      <div style="padding: 30px; background-color: #ffffff; color: #333333;">
        <p>Hello Admin,</p>
        <p>You have requested to change/reset your admin account password on the PU NSS Portal.</p>
        <p>Your One-Time Password (OTP) is:</p>
        <div style="text-align: center; margin: 25px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #b71c1c; background-color: #fee2e2; padding: 10px 24px; border-radius: 8px; border: 1px dashed #b71c1c;">
            ${otpCode}
          </span>
        </div>
        <p style="font-size: 0.85rem; color: #666666;">This OTP is valid for <strong>10 minutes</strong>. Do not share this code with anyone.</p>
        <p style="font-size: 0.85rem; color: #666666;">If you did not request this, please ignore this email.</p>
      </div>
      <div style="background-color: #f8f9fa; padding: 15px; text-align: center; font-size: 0.8rem; color: #888888; border-top: 1px solid #e0e0e0;">
        &copy; 2026 National Service Scheme - Pondicherry University
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal" <${gmailUser}>`,
      to: toEmail,
      subject: `[PU NSS Portal] Your Admin Password Reset OTP: ${otpCode}`,
      html: htmlContent
    });

    console.log(`[EMAIL SENT SUCCESSFULLY] Live email delivered to ${toEmail}`);
    return true;
  } catch (err) {
    console.error('[EMAIL SEND FAILURE]', err.message);
    throw new Error(`Gmail delivery failed: ${err.message}`);
  }
}

/**
 * Send Selection Approval Email to Student
 * @param {object} registration 
 */
async function sendSelectionApprovalEmail(registration, options = {}) {
  if (!registration || !registration.email) return false;
  const { tempPassword = null, loginUrl = null, throwOnError = false } = options;

  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    const msg = 'Nodemailer or SMTP pass missing.';
    console.error('[APPROVAL EMAIL SKIPPED]', msg);
    if (throwOnError) throw new Error(msg);
    return false;
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const htmlContent = `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background-color: #ffffff; box-shadow: 0 4px 15px rgba(0,0,0,0.05);">
      <div style="background-color: #0F2042; color: #ffffff; padding: 25px 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px;">PONDICHERRY UNIVERSITY</h2>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #f8fafc; text-transform: uppercase; letter-spacing: 1px;">NATIONAL SERVICE SCHEME (NSS) WING</p>
      </div>

      <div style="padding: 30px 25px; color: #1e293b; line-height: 1.6;">
        <div style="text-align: center; margin-bottom: 20px;">
          <span style="background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 6px 16px; border-radius: 20px; font-weight: 800; font-size: 14px; display: inline-block;">
            APPLICATION APPROVED - VOLUNTEER SELECTED
          </span>
        </div>

        <p style="font-size: 16px; font-weight: 700; color: #0F2042; margin-top: 0;">Dear ${registration.applicant_name},</p>
        
        <p style="font-size: 15px; color: #334155;">
          We are pleased to inform you that your application for the <strong>National Service Scheme (NSS)</strong> at Pondicherry University has been <strong>APPROVED & SELECTED</strong> for the 2026 Volunteer Batch!
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #16a34a; padding: 18px; border-radius: 8px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 600; width: 140px;">Registration ID:</td>
              <td style="padding: 4px 0; color: #b71c1c; font-weight: 800;">${registration.registration_id}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Assigned Unit:</td>
              <td style="padding: 4px 0; color: #0F2042; font-weight: 700;">${registration.unit_number}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Univ Reg / App No:</td>
              <td style="padding: 4px 0; color: #0F2042;">${registration.univ_reg_no}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Department:</td>
              <td style="padding: 4px 0; color: #0F2042;">${registration.department}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #64748b; font-weight: 600;">Course & Year:</td>
              <td style="padding: 4px 0; color: #0F2042;">${registration.course} (${registration.year_of_study})</td>
            </tr>
          </table>
        </div>

        ${
          tempPassword
            ? `
        <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-left: 4px solid #0F2042; padding: 16px; border-radius: 8px; margin: 20px 0;">
          <div style="font-weight: 800; color: #0F2042; margin-bottom: 8px; font-size: 14px;">Volunteer Portal Login Credentials</div>
          <p style="margin: 4px 0; font-size: 13px;"><strong>Login Email:</strong> ${registration.email}</p>
          <p style="margin: 4px 0; font-size: 13px;"><strong>Temporary Password:</strong> <code style="background:#fee2e2;color:#b71c1c;padding:2px 8px;border-radius:4px;font-weight:bold;">${tempPassword}</code></p>
          ${loginUrl ? `<p style="margin: 8px 0 0 0; font-size: 13px;"><strong>Login URL:</strong> <a href="${loginUrl}" style="color:#0284c7;font-weight:700;">${loginUrl}</a></p>` : ''}
          <p style="margin: 8px 0 0 0; font-size: 12px; color: #475569;">You will be asked to change this temporary password on your first login.</p>
        </div>`
            : ''
        }

        <p style="font-size: 14px; color: #334155;">
          <strong>Next Steps:</strong> Your assigned <strong>${registration.unit_number}</strong> Programme Officer / Student Coordinator will contact you directly to add you to the official NSS Volunteer WhatsApp group and brief you regarding upcoming orientation sessions and community service activities.
        </p>

        <p style="font-size: 14px; color: #334155;">
          Welcome to the Pondicherry University NSS Wing family! We look forward to your active participation in "Not Me, But You".
        </p>

        <div style="margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 18px; font-size: 13px; color: #64748b;">
          <strong>Warm regards,</strong><br>
          NSS Programme Coordinator / Unit Team<br>
          Pondicherry University, Kalapet, Puducherry - 605014<br>
          Contact Email: <a href="mailto:nsspondiuni2409@gmail.com" style="color: #0284c7;">nsspondiuni2409@gmail.com</a>
        </div>
      </div>

      <div style="background-color: #f1f5f9; padding: 14px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        &copy; 2026 National Service Scheme - Pondicherry University. All rights reserved.
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"PU NSS Wing" <${gmailUser}>`,
      to: registration.email,
      subject: `[PU NSS Wing] Congratulations! You are Selected as NSS Volunteer 2026 - ${registration.registration_id}`,
      html: htmlContent
    });

    console.log(`[SELECTION EMAIL DELIVERED] Approval email sent to ${registration.email} for ${registration.registration_id}`);
    return true;
  } catch (err) {
    console.error(`[SELECTION EMAIL ERROR] Failed to send approval email to ${registration.email}:`, err.message);
    if (throwOnError) throw err;
    return false;
  }
}

async function sendRejectionEmail(registration, { throwOnError = false } = {}) {
  if (!registration || !registration.email) return false;

  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    if (throwOnError) throw new Error('Nodemailer or SMTP pass missing.');
    return false;
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const htmlContent = `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0F2042; color: #ffffff; padding: 24px 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px; font-weight: 800;">PONDICHERRY UNIVERSITY</h2>
        <p style="margin: 6px 0 0 0; font-size: 12px; color: #f8fafc; letter-spacing: 1px;">NATIONAL SERVICE SCHEME (NSS) WING</p>
      </div>
      <div style="padding: 28px 24px; color: #1e293b; line-height: 1.6;">
        <p style="font-size: 16px; font-weight: 700; color: #0F2042; margin-top: 0;">Dear ${registration.applicant_name},</p>
        <p style="font-size: 14px; color: #334155;">
          Thank you for your interest in joining the <strong>National Service Scheme (NSS)</strong> at Pondicherry University (${registration.unit_number}, Application ID: <strong>${registration.registration_id}</strong>).
        </p>
        <p style="font-size: 14px; color: #334155;">
          After carefully reviewing all applications for the current intake, we regret to inform you that your application has not been selected for this batch due to limited unit capacity.
        </p>
        <p style="font-size: 14px; color: #334155;">
          We deeply appreciate your enthusiasm for community service and encourage you to participate in campus outreach initiatives and future NSS drives.
        </p>
        <div style="margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 13px; color: #64748b;">
          <strong>Warm regards,</strong><br>
          NSS Programme Coordinator / ${registration.unit_number}<br>
          Pondicherry University, Kalapet, Puducherry - 605014
        </div>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"PU NSS Wing" <${gmailUser}>`,
      to: registration.email,
      subject: `[PU NSS Wing] Application Status Update - ${registration.registration_id}`,
      html: htmlContent
    });
    return true;
  } catch (err) {
    console.error(`[REJECTION EMAIL ERROR] Failed to send to ${registration.email}:`, err.message);
    if (throwOnError) throw err;
    return false;
  }
}

/**
 * Send Login Verification OTP Email to Admin
 * @param {string} toEmail 
 * @param {string} otpCode 
 * @param {string} username 
 */
async function sendLoginOTPEmail(toEmail, otpCode, username = 'Admin') {
  try {
    require('dotenv').config();
  } catch (e) {}

  console.log(`\n==================================================`);
  console.log(`[PU NSS PORTAL] LOGIN 2FA OTP GENERATED`);
  console.log(`Recipient Email: ${toEmail}`);
  console.log(`Username: ${username}`);
  console.log(`OTP Code: ${otpCode}`);
  console.log(`Validity: 10 Minutes`);
  console.log(`==================================================\n`);

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    console.error('[LOGIN OTP SKIPPED] Nodemailer or SMTP pass missing.');
    throw new Error('Email service configuration missing.');
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
      <div style="background-color: #002B49; color: #ffffff; padding: 22px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px; font-weight: 700;">Pondicherry University - NSS Portal</h2>
        <p style="margin: 6px 0 0 0; font-size: 0.85rem; color: #e2e8f0;">Admin Login Verification Code (2FA)</p>
      </div>
      <div style="padding: 30px; color: #333333; line-height: 1.6;">
        <p style="font-size: 15px; font-weight: 600; color: #002B49;">Hello Admin (${username}),</p>
        <p style="font-size: 14px; color: #475569;">A login attempt was made to access the PU NSS Admin Portal.</p>
        <p style="font-size: 14px; color: #475569;">Please use the following 6-digit One-Time Password (OTP) to complete your login:</p>
        <div style="text-align: center; margin: 25px 0;">
          <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #b71c1c; background-color: #fee2e2; padding: 12px 28px; border-radius: 8px; border: 2px dashed #b71c1c; display: inline-block;">
            ${otpCode}
          </span>
        </div>
        <p style="font-size: 0.85rem; color: #64748b;">This OTP is valid for <strong>10 minutes</strong>. Never share this security code with anyone.</p>
        <p style="font-size: 0.85rem; color: #94a3b8;">If you did not initiate this login request, please secure your admin account immediately.</p>
      </div>
      <div style="background-color: #f8fafc; padding: 15px; text-align: center; font-size: 0.8rem; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        &copy; 2026 National Service Scheme - Pondicherry University
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal Security" <${gmailUser}>`,
      to: toEmail,
      subject: `[PU NSS Portal] Admin Login Verification OTP: ${otpCode}`,
      html: htmlContent
    });

    console.log(`[LOGIN OTP EMAIL SENT SUCCESSFULLY] Delivered to ${toEmail}`);
    return true;
  } catch (err) {
    console.error('[LOGIN OTP EMAIL FAILURE]', err.message);
    throw new Error(`Gmail delivery failed: ${err.message}`);
  }
}

/**
 * Send Login Notification Security Alert Email to Admin
 * @param {string} toEmail 
 * @param {object} details 
 */
async function sendLoginNotificationEmail(toEmail, details = {}) {
  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) return false;

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const { username = 'Admin', ip = 'Unknown IP', userAgent = 'Unknown Browser', time = new Date().toLocaleString() } = details;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
      <div style="background-color: #166534; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">PU NSS Admin Portal - Security Alert</h2>
        <p style="margin: 4px 0 0 0; font-size: 0.85rem; color: #dcfce7;">Successful Admin Login Notification</p>
      </div>
      <div style="padding: 25px; color: #333333; line-height: 1.6;">
        <p style="font-size: 15px; font-weight: 600; color: #166534;">Successful Login Detected</p>
        <p style="font-size: 14px; color: #475569;">Admin user <strong>${username}</strong> has successfully logged into the PU NSS Admin Control Center.</p>
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #16a34a; padding: 14px; border-radius: 6px; margin: 18px 0; font-size: 13px;">
          <p style="margin: 3px 0;"><strong>Username:</strong> ${username}</p>
          <p style="margin: 3px 0;"><strong>Timestamp:</strong> ${time}</p>
          <p style="margin: 3px 0;"><strong>IP Address:</strong> ${ip}</p>
          <p style="margin: 3px 0;"><strong>Browser/Device:</strong> ${userAgent}</p>
        </div>
        <p style="font-size: 0.85rem; color: #64748b;">If this was you, no action is needed. If you did not log in, please change your password immediately.</p>
      </div>
      <div style="background-color: #f8fafc; padding: 12px; text-align: center; font-size: 0.75rem; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        &copy; 2026 National Service Scheme - Pondicherry University
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal Security" <${gmailUser}>`,
      to: toEmail,
      subject: `[SECURITY ALERT] Admin Logged In: ${username}`,
      html: htmlContent
    });
    console.log(`[LOGIN ALERT SENT] Security alert sent to ${toEmail}`);
    return true;
  } catch (err) {
    console.error(`[LOGIN ALERT ERROR]`, err.message);
    return false;
  }
}

async function sendCoordinatorCredentialsEmail({ name, email, username, unitNumber, tempPassword, loginUrl }) {
  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    throw new Error('Nodemailer or SMTP pass missing.');
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background-color: #0F2042; color: #ffffff; padding: 22px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">Pondicherry University - NSS Portal</h2>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #e2e8f0;">NSS Unit Coordinator Account Credentials</p>
      </div>
      <div style="padding: 28px; background-color: #ffffff; color: #1e293b; line-height: 1.6;">
        <p>Dear <strong>${name}</strong>,</p>
        <p>An NSS Unit Coordinator account has been created/reset for you on the Pondicherry University NSS Portal.</p>
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0F2042; padding: 16px; border-radius: 8px; margin: 18px 0; font-size: 14px;">
          <p style="margin: 4px 0;"><strong>Assigned Unit:</strong> ${unitNumber}</p>
          <p style="margin: 4px 0;"><strong>Username:</strong> ${username || email}</p>
          <p style="margin: 4px 0;"><strong>Email:</strong> ${email}</p>
          <p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code style="background:#fee2e2;color:#b71c1c;padding:2px 8px;border-radius:4px;font-weight:bold;">${tempPassword}</code></p>
          ${loginUrl ? `<p style="margin: 8px 0 0 0;"><strong>Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a></p>` : ''}
        </div>
        <p style="font-size: 13px; color: #64748b;">You will be required to verify an Email OTP and change your temporary password on your first login.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"PU NSS Portal" <${gmailUser}>`,
    to: email,
    subject: `[PU NSS Portal] Coordinator Account Credentials (${unitNumber})`,
    html: htmlContent
  });
  return true;
}

async function sendCertificateEmail({
  toEmail,
  volunteerName,
  certType,
  eventTitle,
  verificationCode,
  verifyUrl,
  pdfBuffer
}) {
  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    throw new Error('Nodemailer or SMTP pass missing.');
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const label =
    certType === 'completion'
      ? 'NSS Completion Certificate'
      : `NSS Event Certificate (${eventTitle || 'NSS Activity'})`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background-color: #0F2042; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">Pondicherry University - NSS Wing</h2>
        <p style="margin: 6px 0 0 0; font-size: 13px; color: #fde68a;">Official Digital Certificate</p>
      </div>
      <div style="padding: 26px; background-color: #ffffff; color: #1e293b; line-height: 1.6;">
        <p>Dear <strong>${volunteerName}</strong>,</p>
        <p>Congratulations! Your <strong>${label}</strong> has been issued by the Pondicherry University NSS Wing and is attached to this email as a PDF.</p>
        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 13px;">
          <p style="margin: 4px 0;"><strong>Verification Code:</strong> <code>${verificationCode}</code></p>
          ${verifyUrl ? `<p style="margin: 4px 0;"><strong>Verify Authenticity:</strong> <a href="${verifyUrl}">${verifyUrl}</a></p>` : ''}
        </div>
        <p style="font-size: 13px; color: #64748b;">Warm regards,<br>Pondicherry University NSS Wing</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"PU NSS Wing" <${gmailUser}>`,
    to: toEmail,
    subject: `[PU NSS Wing] Your ${label} (${verificationCode})`,
    html: htmlContent,
    attachments: [
      {
        filename: `NSS_Certificate_${verificationCode}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf'
      }
    ]
  });
  return true;
}

async function sendAnnouncementEmail({ toEmail, volunteerName, title, body, unitLabel }) {
  try {
    require('dotenv').config();
  } catch (e) {}

  const gmailUser = process.env.GMAIL_USER || 'nsspondiuni2409@gmail.com';
  const gmailPass = process.env.GMAIL_PASS || process.env.SMTP_PASS || 'qikdszaasapkypzu';

  if (!gmailPass || !nodemailer) {
    throw new Error('Nodemailer or SMTP pass missing.');
  }

  const transporter = nodemailer.createTransport(
    process.env.SMTP_HOST ? {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || gmailUser,
        pass: gmailPass
      }
    } : {
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass
      }
    }
  );

  const safeBodyHtml = String(body || '').replace(/\n/g, '<br>');

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background-color: #0F2042; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">Pondicherry University - NSS Wing</h2>
        <p style="margin: 6px 0 0 0; font-size: 12px; color: #fde68a;">Official Announcement • ${unitLabel || 'All Units'}</p>
      </div>
      <div style="padding: 26px; background-color: #ffffff; color: #1e293b; line-height: 1.6;">
        <p>Dear <strong>${volunteerName || 'NSS Volunteer'}</strong>,</p>
        <h3 style="margin: 8px 0 12px 0; color: #0F2042;">${title}</h3>
        <div style="background-color: #f8fafc; border-left: 4px solid #0F2042; padding: 14px; border-radius: 6px; font-size: 14px;">
          ${safeBodyHtml}
        </div>
        <p style="margin-top: 20px; font-size: 12.5px; color: #64748b;">
          Pondicherry University National Service Scheme (NSS)
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"PU NSS Wing" <${gmailUser}>`,
    to: toEmail,
    subject: `[PU NSS Announcement] ${title}`,
    html: htmlContent
  });
  return true;
}

module.exports = { 
  sendOTPEmail, 
  sendSelectionApprovalEmail,
  sendRejectionEmail,
  sendLoginOTPEmail,
  sendLoginNotificationEmail,
  sendCoordinatorCredentialsEmail,
  sendCertificateEmail,
  sendAnnouncementEmail
};




