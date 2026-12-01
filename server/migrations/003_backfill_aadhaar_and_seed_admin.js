const bcrypt = require('bcryptjs');
const {
  CIPHER_PREFIX,
  encryptAadhaar,
  decryptAadhaar,
  hashAadhaar,
  getAadhaarLast4
} = require('../utils/crypto');

module.exports = async function up(client) {
  // 1. Encrypt & hash existing plaintext Aadhaar values
  const { rows: regs } = await client.query(
    `SELECT id, aadhaar_number, aadhaar_hash, aadhaar_last4
     FROM registrations
     WHERE aadhaar_hash IS NULL
        OR aadhaar_last4 IS NULL
        OR aadhaar_number NOT LIKE $1`,
    [`${CIPHER_PREFIX}%`]
  );

  for (const row of regs) {
    const plain = decryptAadhaar(row.aadhaar_number);
    const encrypted = encryptAadhaar(plain);
    const hashed = hashAadhaar(plain);
    const last4 = getAadhaarLast4(plain);

    await client.query(
      `UPDATE registrations
       SET aadhaar_number = $1, aadhaar_hash = $2, aadhaar_last4 = $3
       WHERE id = $4`,
      [encrypted, hashed, last4, row.id]
    );
  }

  console.log(`   -> Encrypted/verified Aadhaar records: ${regs.length} updated.`);

  // 2. Seed initial admin ONLY if no admin exists, reading email & password from env
  const { rows: adminCountRows } = await client.query('SELECT COUNT(*)::int AS count FROM admins');
  const adminCount = adminCountRows[0] ? adminCountRows[0].count : 0;

  if (adminCount === 0) {
    const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || '';

    if (!adminEmail || !adminPassword) {
      throw new Error(
        'No admin exists in database and DEFAULT_ADMIN_EMAIL (or ADMIN_EMAIL) / DEFAULT_ADMIN_PASSWORD are not set in environment.'
      );
    }

    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await client.query(
      `INSERT INTO admins (username, password_hash, full_name, email, role, must_change_password)
       VALUES ($1, $2, $3, $4, $5, TRUE)`,
      ['admin', passwordHash, 'PU NSS Super Administrator', adminEmail, 'superadmin']
    );
    console.log('   -> Seeded initial admin from env with must_change_password = TRUE.');
  }
};
