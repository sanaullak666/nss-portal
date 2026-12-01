const fs = require('fs');
const path = require('path');
const { validateEnv } = require('../config/env');
const { pool } = require('../config/database');

async function runMigrations() {
  validateEnv({ requireSessionSecret: false, requireAadhaarKey: true });

  const migrationsDir = __dirname;
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const { rows: appliedRows } = await client.query('SELECT version FROM schema_migrations');
    const appliedSet = new Set(appliedRows.map((r) => r.version));

    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file !== 'run.js' && (file.endsWith('.sql') || file.endsWith('.js')))
      .sort();

    let ranCount = 0;

    for (const file of files) {
      const version = file.replace(/\.(sql|js)$/, '');
      if (appliedSet.has(version)) {
        continue;
      }

      console.log(`Running migration: ${file}...`);
      const fullPath = path.join(migrationsDir, file);

      await client.query('BEGIN');
      try {
        if (file.endsWith('.sql')) {
          const sql = fs.readFileSync(fullPath, 'utf8');
          await client.query(sql);
        } else {
          const migrationFn = require(fullPath);
          if (typeof migrationFn !== 'function') {
            throw new Error(`JS migration ${file} must export an async function(client).`);
          }
          await migrationFn(client);
        }

        await client.query(
          'INSERT INTO schema_migrations (version, name) VALUES ($1, $2)',
          [version, file]
        );
        await client.query('COMMIT');
        console.log(`Applied migration: ${file}`);
        ranCount++;
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Migration failed (${file}):`, err.message);
        throw err;
      }
    }

    if (ranCount === 0) {
      console.log('Database is already up to date (0 pending migrations).');
    } else {
      console.log(`All migrations applied successfully (${ranCount} executed).`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
