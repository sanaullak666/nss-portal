const db = require('../config/database');

const INITIAL_VERSION = 1;

async function withPoolClient(fn) {
  const client = await db.pool.connect();
  try {
    return await fn(client);
  } finally {
    if (client && typeof client.release === 'function') {
      client.release();
    }
  }
}

/**
 * Read the authoritative cross-instance sync version from PostgreSQL.
 * Avoids per-instance L1 caching so serverless lambdas never observe stale versions.
 */
async function getSyncVersion() {
  try {
    return await withPoolClient(async (client) => {
      const { rows } = await client.query(
        'SELECT version FROM sync_state WHERE id = 1 LIMIT 1'
      );
      if (rows && rows.length > 0) {
        const parsed = Number(rows[0].version);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : INITIAL_VERSION;
      }

      const { rows: inserted } = await client.query(
        `INSERT INTO sync_state (id, version)
         VALUES (1, 1)
         ON CONFLICT (id) DO UPDATE SET version = sync_state.version
         RETURNING version`
      );
      const parsed = Number(inserted && inserted[0] && inserted[0].version);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : INITIAL_VERSION;
    });
  } catch (err) {
    if (err?.code !== '42P01') {
      console.error('getSyncVersion Error:', err?.message || err);
    }
    return INITIAL_VERSION;
  }
}

/**
 * Atomically increment the global sync_state version after DB writes and cache clears complete.
 */
async function bumpSyncVersion() {
  try {
    return await withPoolClient(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO sync_state (id, version, updated_at)
         VALUES (1, 2, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE
           SET version = sync_state.version + 1,
               updated_at = CURRENT_TIMESTAMP
         RETURNING version`
      );
      const parsed = Number(rows && rows[0] && rows[0].version);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : INITIAL_VERSION;
    });
  } catch (err) {
    if (err?.code !== '42P01') {
      console.error('bumpSyncVersion Error:', err?.message || err);
    }
    return null;
  }
}

module.exports = {
  getSyncVersion,
  bumpSyncVersion
};
