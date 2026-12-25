const path = require('path');
const dotenv = require('dotenv');

let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch (e) {
  nodemailer = null;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let cachedTransporterKey = null;
let cachedTransporter = null;

function createMailTransporter() {
  try {
    dotenv.config({ path: path.resolve(__dirname, '../../.env') });
  } catch (e) {}

  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_PASS || process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();

  if (!gmailUser || !gmailPass) {
    throw new Error('GMAIL_USER and GMAIL_PASS (or SMTP_PASS) must be configured in environment.');
  }
  if (!nodemailer) {
    throw new Error('Nodemailer package is not installed.');
  }

  const smtpHost = process.env.SMTP_HOST || '';
  const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
  const smtpSecure = process.env.SMTP_SECURE === 'true';
  const smtpUser = process.env.SMTP_USER || gmailUser;
  const cacheKey = `${smtpHost}|${smtpPort}|${smtpSecure}|${smtpUser}|${gmailPass}`;

  if (cachedTransporter && cachedTransporterKey === cacheKey) {
    return { transporter: cachedTransporter, gmailUser };
  }

  if (cachedTransporter && typeof cachedTransporter.close === 'function') {
    try {
      cachedTransporter.close();
    } catch {}
  }

  const transportOptions = smtpHost
    ? {
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: gmailPass
        }
      }
    : {
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailPass
        }
      };

  const transporter = nodemailer.createTransport({
    ...transportOptions,
    pool: true,
    maxConnections: 3,
    maxMessages: 100
  });

  cachedTransporterKey = cacheKey;
  cachedTransporter = transporter;
  return { transporter, gmailUser };
}

function renderEmailLayout({
  eyebrow = 'National Service Scheme',
  title = 'Pondicherry University NSS',
  subtitle = '',
  accent = '#991B1B',
  badgeText = '',
  badgeBg = '#FEF2F2',
  badgeColor = '#991B1B',
  bodyHtml = '',
  footerNote = ''
}) {
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Inter','Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#172033;-webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F1F5F9;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 8px 28px rgba(15,23,42,0.06);">
            <tr>
              <td style="height:5px;background-color:${accent};font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:26px 32px 20px 32px;background-color:#0F172A;background-image:linear-gradient(135deg,#091442 0%,#172033 100%);text-align:left;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td>
                      <div style="font-size:10px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#FCA5A5;margin-bottom:6px;">
                        ${escapeHtml(eyebrow)} &middot; Pondicherry University
                      </div>
                      <h1 style="margin:0;font-size:21px;font-weight:700;line-height:1.25;color:#FFFFFF;">
                        ${escapeHtml(title)}
                      </h1>
                      ${
                        subtitle
                          ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.45;color:#CBD5E1;">${escapeHtml(subtitle)}</p>`
                          : ''
                      }
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 32px 26px 32px;font-size:14px;line-height:1.6;color:#334155;">
                ${
                  badgeText
                    ? `<div style="margin-bottom:18px;">
                        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
                          ${escapeHtml(badgeText)}
                        </span>
                      </div>`
                    : ''
                }
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;text-align:center;">
                ${
                  footerNote
                    ? `<p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#64748B;">${footerNote}</p>`
                    : ''
                }
                <p style="margin:0;font-size:11px;color:#94A3B8;line-height:1.5;">
                  &ldquo;Not Me, But You&rdquo; &middot; &copy; ${year} National Service Scheme (NSS), Pondicherry University<br/>
                  Kalapet, Puducherry &ndash; 605014
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderOtpBoxes(otpCode) {
  const digits = String(otpCode || '').replace(/\D/g, '').slice(0, 6).split('');
  const cells = digits
    .map(
      (d) => `<td align="center" valign="middle" style="width:46px;height:56px;background-color:#FEF2F2;border:1.5px solid #991B1B;border-radius:10px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:26px;font-weight:800;color:#991B1B;line-height:56px;">${escapeHtml(d)}</td>`
    )
    .join('<td style="width:8px;font-size:0;line-height:0;">&nbsp;</td>');

  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:22px auto 18px auto;">
    <tr>${cells}</tr>
  </table>`;
}

function renderDetailTable(rows = [], accentColor = '#991B1B') {
  const bodyRows = rows
    .filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '')
    .map(
      (r, idx) => `<tr>
        <td style="padding:8px 0;${idx > 0 ? 'border-top:1px solid #E2E8F0;' : ''}font-size:12px;font-weight:600;color:#64748B;width:38%;vertical-align:top;">${escapeHtml(r.label)}</td>
        <td style="padding:8px 0;${idx > 0 ? 'border-top:1px solid #E2E8F0;' : ''}font-size:13px;font-weight:${r.bold ? '700' : '500'};color:${r.color || '#0F172A'};vertical-align:top;word-break:break-word;">${r.html ? r.value : escapeHtml(r.value)}</td>
      </tr>`
    )
    .join('');

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid ${accentColor};border-radius:10px;padding:12px 16px;margin:18px 0;">
    <tr>
      <td>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${bodyRows}</table>
      </td>
    </tr>
  </table>`;
}

function renderCtaButton(href, label, bgColor = '#991B1B') {
  if (!href) return '';
  return `<div style="margin:22px 0 8px 0;">
    <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;border-radius:999px;background-color:${bgColor};color:#FFFFFF;font-size:13px;font-weight:700;text-decoration:none;letter-spacing:0.2px;">
      ${escapeHtml(label)} &rarr;
    </a>
  </div>`;
}

/**
 * Send OTP Email for Password Reset
 */
async function sendOTPEmail(toEmail, otpCode) {
  const { transporter, gmailUser } = createMailTransporter();

  const htmlContent = renderEmailLayout({
    eyebrow: 'Security Verification',
    title: 'Password Reset Request',
    subtitle: 'Use this one-time code to reset your PU NSS Portal password.',
    accent: '#991B1B',
    badgeText: 'Expires in 10 minutes',
    badgeBg: '#FEF2F2',
    badgeColor: '#991B1B',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:600;color:#0F172A;">Hello,</p>
      <p style="margin:0 0 8px 0;">We received a request to reset the password for your Pondicherry University NSS Portal account. Enter the 6-digit code below to continue:</p>
      ${renderOtpBoxes(otpCode)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px;margin-top:14px;">
        <tr>
          <td style="font-size:12px;color:#475569;line-height:1.5;">
            <strong style="color:#0F172A;">Security tip:</strong> Never share this code with anyone. NSS coordinators and admins will never ask for your OTP.
          </td>
        </tr>
      </table>
    `,
    footerNote: 'If you did not request a password reset, you can safely ignore this email.'
  });

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal" <${gmailUser}>`,
      to: toEmail,
      subject: `[PU NSS Portal] Your Password Reset OTP: ${otpCode}`,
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
 * Send Selection Approval Email to Student (extended with optional portal credentials)
 */
async function sendSelectionApprovalEmail(registration, options = {}) {
  if (!registration || !registration.email) return false;
  const { tempPassword = null, loginUrl = null, throwOnError = false } = options;

  let transporter;
  let gmailUser;
  try {
    ({ transporter, gmailUser } = createMailTransporter());
  } catch (cfgErr) {
    console.error('[APPROVAL EMAIL SKIPPED]', cfgErr.message);
    if (throwOnError) throw cfgErr;
    return false;
  }

  const currentYear = new Date().getFullYear();
  const parsedYear = registration.created_at ? new Date(registration.created_at).getFullYear() : NaN;
  const batchYear = Number.isFinite(parsedYear) ? parsedYear : currentYear;

  const detailsHtml = renderDetailTable(
    [
      { label: 'Registration ID', value: registration.registration_id, bold: true, color: '#991B1B' },
      { label: 'Assigned Unit', value: registration.unit_number, bold: true, color: '#0F172A' },
      { label: 'Univ Reg / App No', value: registration.univ_reg_no },
      { label: 'Department', value: registration.department },
      { label: 'Course & Year', value: `${registration.course} (${registration.year_of_study})` }
    ],
    '#15803D'
  );

  const credentialsHtml = tempPassword
    ? renderDetailTable(
        [
          { label: 'Login Email', value: registration.email, bold: true },
          {
            label: 'Temporary Password',
            value: `<code style="background:#FEF2F2;color:#991B1B;border:1px solid #FECACA;padding:3px 9px;border-radius:6px;font-family:Consolas,monospace;font-weight:700;font-size:13px;">${escapeHtml(tempPassword)}</code>`,
            html: true
          }
        ],
        '#091442'
      ) +
      `<p style="margin:6px 0 0 0;font-size:12px;color:#64748B;">Please change this temporary password immediately after your first login.</p>` +
      renderCtaButton(loginUrl, 'Sign In to NSS PU Portal', '#172033')
    : '';

  const htmlContent = renderEmailLayout({
    eyebrow: 'Volunteer Selection',
    title: `Welcome to NSS Batch ${batchYear}`,
    subtitle: 'Your application has been approved and selected.',
    accent: '#15803D',
    badgeText: 'Application Approved',
    badgeBg: '#DCFCE7',
    badgeColor: '#15803D',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(registration.applicant_name)},</p>
      <p style="margin:0 0 12px 0;">
        Congratulations! Your application for the <strong>National Service Scheme (NSS)</strong> at Pondicherry University has been <strong>approved and selected</strong> for the ${batchYear} batch.
      </p>
      ${detailsHtml}
      ${credentialsHtml}
      <p style="margin:18px 0 0 0;font-size:13px;color:#475569;">
        <strong>Next Steps:</strong> Your assigned <strong>${escapeHtml(registration.unit_number)}</strong> Unit Leader will reach out with orientation details and upcoming community service activities.
      </p>
    `,
    footerNote: `Questions? Reply or contact <a href="mailto:${escapeHtml(gmailUser)}" style="color:#991B1B;text-decoration:none;font-weight:600;">${escapeHtml(gmailUser)}</a>.`
  });

  try {
    await transporter.sendMail({
      from: `"PU NSS Wing" <${gmailUser}>`,
      to: registration.email,
      subject: `[PU NSS Wing] Congratulations! You are Selected as NSS Volunteer ${batchYear} - ${registration.registration_id}`,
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

  let transporter;
  let gmailUser;
  try {
    ({ transporter, gmailUser } = createMailTransporter());
  } catch (cfgErr) {
    if (throwOnError) throw cfgErr;
    return false;
  }

  const htmlContent = renderEmailLayout({
    eyebrow: 'Volunteer Selection',
    title: 'Application Status Update',
    subtitle: `Application ID: ${registration.registration_id}`,
    accent: '#64748B',
    badgeText: 'Not Selected',
    badgeBg: '#F1F5F9',
    badgeColor: '#475569',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(registration.applicant_name)},</p>
      <p style="margin:0 0 12px 0;">
        Thank you for your interest in joining the <strong>National Service Scheme (NSS)</strong> at Pondicherry University.
      </p>
      ${renderDetailTable(
        [
          { label: 'Application ID', value: registration.registration_id, bold: true },
          { label: 'Unit Applied', value: registration.unit_number }
        ],
        '#64748B'
      )}
      <p style="margin:0 0 12px 0;">
        After reviewing all applications for this intake, we regret to inform you that your application was not selected due to limited unit capacity.
      </p>
      <p style="margin:0;color:#475569;">
        We appreciate your enthusiasm for community service and encourage you to participate in future NSS drives and campus initiatives.
      </p>
    `
  });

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
 * Send Login Verification OTP Email
 */
async function sendLoginOTPEmail(toEmail, otpCode, username = 'Admin') {
  const { transporter, gmailUser } = createMailTransporter();
  const displayName = String(username || 'Admin').replace(/^\(|\)$/g, '').trim();

  const htmlContent = renderEmailLayout({
    eyebrow: 'Two-Factor Verification',
    title: 'Login Verification Code',
    subtitle: 'Complete your sign-in to the PU NSS Portal.',
    accent: '#991B1B',
    badgeText: 'Expires in 10 minutes',
    badgeBg: '#FEF2F2',
    badgeColor: '#991B1B',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Hello ${escapeHtml(displayName)},</p>
      <p style="margin:0 0 8px 0;">A sign-in attempt was detected on your PU NSS Portal account. Enter the 6-digit verification code below to finish signing in:</p>
      ${renderOtpBoxes(otpCode)}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 16px;margin-top:14px;">
        <tr>
          <td style="font-size:12px;color:#475569;line-height:1.5;">
            <strong style="color:#0F172A;">Keep your account safe:</strong> Never share this code with anyone. If you did not try to sign in, change your password immediately.
          </td>
        </tr>
      </table>
    `,
    footerNote: 'This is an automated security email from PU NSS Portal.'
  });

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal Security" <${gmailUser}>`,
      to: toEmail,
      subject: `[PU NSS Portal] Login Verification OTP: ${otpCode}`,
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
 * Send Login Notification Security Alert Email
 */
async function sendLoginNotificationEmail(toEmail, details = {}) {
  let transporter;
  let gmailUser;
  try {
    ({ transporter, gmailUser } = createMailTransporter());
  } catch (cfgErr) {
    return false;
  }

  const { username = 'Admin', ip = 'Unknown IP', userAgent = 'Unknown Browser', time = new Date().toLocaleString() } = details;

  const htmlContent = renderEmailLayout({
    eyebrow: 'Security Alert',
    title: 'Successful Login Detected',
    subtitle: 'Your PU NSS Portal account was just accessed.',
    accent: '#15803D',
    badgeText: 'New Sign-In',
    badgeBg: '#DCFCE7',
    badgeColor: '#15803D',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">User <strong>${escapeHtml(username)}</strong> signed in to the Pondicherry University NSS Portal. Review the details below:</p>
      ${renderDetailTable(
        [
          { label: 'Account', value: username, bold: true },
          { label: 'Time', value: time },
          { label: 'IP Address', value: ip },
          { label: 'Device / Browser', value: userAgent }
        ],
        '#15803D'
      )}
      <p style="margin:12px 0 0 0;font-size:12px;color:#64748B;">
        If this was you, no action is needed. If you do not recognize this sign-in, please reset your password immediately.
      </p>
    `
  });

  try {
    await transporter.sendMail({
      from: `"PU NSS Portal Security" <${gmailUser}>`,
      to: toEmail,
      subject: `[SECURITY ALERT] User Logged In: ${username}`,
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
  const { transporter, gmailUser } = createMailTransporter();

  const htmlContent = renderEmailLayout({
    eyebrow: 'Unit Leader Access',
    title: 'Account Credentials Ready',
    subtitle: `Assigned to ${unitNumber}`,
    accent: '#091442',
    badgeText: unitNumber,
    badgeBg: '#EEF2FF',
    badgeColor: '#091442',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(name)},</p>
      <p style="margin:0 0 12px 0;">An NSS Unit Leader account has been created or reset for you on the Pondicherry University NSS Portal.</p>
      ${renderDetailTable(
        [
          { label: 'Assigned Unit', value: unitNumber, bold: true },
          { label: 'Username', value: username || email, bold: true },
          { label: 'Email', value: email },
          {
            label: 'Temporary Password',
            value: `<code style="background:#FEF2F2;color:#991B1B;border:1px solid #FECACA;padding:3px 9px;border-radius:6px;font-family:Consolas,monospace;font-weight:700;font-size:13px;">${escapeHtml(tempPassword)}</code>`,
            html: true
          }
        ],
        '#091442'
      )}
      ${renderCtaButton(loginUrl, 'Open NSS PU Portal', '#172033')}
      <p style="margin:12px 0 0 0;font-size:12px;color:#64748B;">You will be asked to verify an Email OTP and set a new password on your first login.</p>
    `
  });

  await transporter.sendMail({
    from: `"PU NSS Portal" <${gmailUser}>`,
    to: email,
    subject: `[PU NSS Portal] Unit Leader Account Credentials (${unitNumber})`,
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
  const { transporter, gmailUser } = createMailTransporter();

  const label =
    certType === 'completion'
      ? 'NSS Completion Certificate'
      : `NSS Event Certificate (${eventTitle || 'NSS Activity'})`;

  const htmlContent = renderEmailLayout({
    eyebrow: 'Official Digital Certificate',
    title: certType === 'completion' ? 'Completion Certificate Issued' : 'Event Certificate Issued',
    subtitle: label,
    accent: '#D97706',
    badgeText: 'PDF Attached',
    badgeBg: '#FEF3C7',
    badgeColor: '#B45309',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(volunteerName)},</p>
      <p style="margin:0 0 12px 0;">Congratulations! Your <strong>${escapeHtml(label)}</strong> has been issued by the Pondicherry University NSS Wing and is attached to this email as an official PDF.</p>
      ${renderDetailTable(
        [
          { label: 'Certificate Type', value: label, bold: true },
          {
            label: 'Verification Code',
            value: `<code style="background:#F1F5F9;color:#0F172A;padding:2px 8px;border-radius:6px;font-family:Consolas,monospace;font-weight:700;">${escapeHtml(verificationCode)}</code>`,
            html: true
          }
        ],
        '#D97706'
      )}
      ${renderCtaButton(verifyUrl, 'Verify Certificate Online', '#991B1B')}
    `
  });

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
  const { transporter, gmailUser } = createMailTransporter();
  const safeBodyHtml = escapeHtml(body || '').replace(/\n/g, '<br>');

  const htmlContent = renderEmailLayout({
    eyebrow: 'Official Announcement',
    title: title,
    subtitle: unitLabel ? `${unitLabel}` : 'Pondicherry University NSS Wing',
    accent: '#991B1B',
    badgeText: 'NSS Notice',
    badgeBg: '#FEF2F2',
    badgeColor: '#991B1B',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(volunteerName || 'NSS Volunteer')},</p>
      <div style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #991B1B;border-radius:10px;padding:16px 18px;font-size:14px;line-height:1.65;color:#1E293B;">
        ${safeBodyHtml}
      </div>
    `
  });

  await transporter.sendMail({
    from: `"PU NSS Wing" <${gmailUser}>`,
    to: toEmail,
    subject: `[PU NSS Announcement] ${title}`,
    html: htmlContent
  });
  return true;
}

async function sendLegacyClaimOtpEmail(toEmail, otpCode, uid) {
  const { transporter, gmailUser } = createMailTransporter();

  const htmlContent = renderEmailLayout({
    eyebrow: '2026-2028 UID Verification',
    title: 'Verify Your Email to Claim UID',
    subtitle: `Confirm your email address for ${uid}`,
    accent: '#991B1B',
    badgeText: 'Expires in 10 minutes',
    badgeBg: '#FEF2F2',
    badgeColor: '#991B1B',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:600;color:#0F172A;">Hello,</p>
      <p style="margin:0 0 8px 0;">Use the 6-digit verification code below to verify your email address and claim PU NSS UID <strong>${escapeHtml(uid)}</strong>:</p>
      ${renderOtpBoxes(otpCode)}
      <p style="margin:12px 0 0 0;font-size:12px;color:#64748B;">Never share this OTP with anyone.</p>
    `,
    footerNote: 'If you did not initiate this PU NSS UID claim, you can safely ignore this email.'
  });

  await transporter.sendMail({
    from: `"PU NSS Portal" <${gmailUser}>`,
    to: toEmail,
    subject: `[PU NSS Portal] UID Claim Verification OTP: ${otpCode}`,
    html: htmlContent
  });
  return true;
}

async function sendLegacyPasswordResetNoticeEmail(registration, { loginUrl = null, resetUrl = null } = {}) {
  if (!registration || !registration.email) return false;
  const { transporter, gmailUser } = createMailTransporter();

  const htmlContent = renderEmailLayout({
    eyebrow: '2026-2028 UID Claimed',
    title: 'NSS UID Linked to Your Account',
    subtitle: `${registration.registration_id} · ${registration.unit_number}`,
    accent: '#15803D',
    badgeText: 'Active Volunteer',
    badgeBg: '#DCFCE7',
    badgeColor: '#15803D',
    bodyHtml: `
      <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#0F172A;">Dear ${escapeHtml(registration.applicant_name)},</p>
      <p style="margin:0 0 12px 0;">Your PU NSS UID <strong>${escapeHtml(registration.registration_id)}</strong> has been claimed and linked to your existing portal volunteer account (${escapeHtml(registration.email)}).</p>
      <p style="margin:0 0 14px 0;font-size:13px;color:#475569;">Sign in with your existing password, or use <strong>Forgot Password</strong> to reset it anytime:</p>
      ${resetUrl ? renderCtaButton(resetUrl, 'Reset Password', '#991B1B') : ''}
      ${loginUrl ? renderCtaButton(loginUrl, 'Sign In to Portal', '#172033') : ''}
    `
  });

  await transporter.sendMail({
    from: `"PU NSS Portal" <${gmailUser}>`,
    to: registration.email,
    subject: `[PU NSS Portal] UID ${registration.registration_id} Claimed — Password Reset Instructions`,
    html: htmlContent
  });
  return true;
}

module.exports = {
  createMailTransporter,
  sendOTPEmail,
  sendSelectionApprovalEmail,
  sendRejectionEmail,
  sendLoginOTPEmail,
  sendLoginNotificationEmail,
  sendCoordinatorCredentialsEmail,
  sendCertificateEmail,
  sendAnnouncementEmail,
  sendLegacyClaimOtpEmail,
  sendLegacyPasswordResetNoticeEmail
};
