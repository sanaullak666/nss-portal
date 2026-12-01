const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const db = require('../server/config/database');

dotenv.config();

async function reseedAdmin() {
  const email = (process.env.DEFAULT_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || '';

  if (!email || !password) {
    console.error('❌ Missing DEFAULT_ADMIN_EMAIL (or ADMIN_EMAIL) and DEFAULT_ADMIN_PASSWORD in environment.');
    process.exit(1);
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    await db.query("DELETE FROM admins WHERE username = 'admin'");

    await db.query(
      `INSERT INTO admins (username, password_hash, full_name, email, role, must_change_password) 
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      ['admin', hashedPassword, 'PU NSS Super Administrator', email, 'superadmin']
    );

    console.log('✅ Admin credentials reset from environment variables (password change required on next login).');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error reseeding admin:', err);
    process.exit(1);
  }
}

reseedAdmin();
