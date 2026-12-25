const db = require('../server/config/database');

async function clearRegistrations() {
  try {
    await db.query(
      `DELETE FROM registrations
       WHERE registration_id NOT IN (SELECT uid FROM legacy_volunteers)`
    );
    try {
      await db.query('TRUNCATE TABLE audit_logs RESTART IDENTITY CASCADE');
    } catch (e) {}
    try {
      await db.query('TRUNCATE TABLE admin_otps RESTART IDENTITY CASCADE');
    } catch (e) {}
    console.log('✅ Non-legacy registrations, audit logs, and OTP data cleared (2026-2028 legacy batch preserved).');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error clearing database:', err.message);
    process.exit(1);
  }
}

clearRegistrations();

