const { Pool } = require('pg');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isServerless = process.env.VERCEL === '1' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

function normalizePoolerConnectionString(rawUrl) {
  if (!rawUrl || process.env.DB_KEEP_SESSION_POOLER === 'true') return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.endsWith('.pooler.supabase.com') && (!parsed.port || parsed.port === '5432')) {
      parsed.port = '6543';
      return parsed.toString();
    }
  } catch (e) {}
  return rawUrl;
}

const rawConnectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  `postgresql://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD)}@${process.env.DB_HOST}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME}`;

const connectionString = normalizePoolerConnectionString(rawConnectionString);

const pool = new Pool({
  connectionString: connectionString,
  ssl: {
    rejectUnauthorized: false
  },
  max: parseInt(process.env.DB_POOL_MAX || (isServerless ? '1' : '3'), 10),
  idleTimeoutMillis: isServerless ? 3000 : 5000,
  connectionTimeoutMillis: 10000,
  allowExitOnIdle: true
});

pool.on('error', (err) => {
  console.error('[PG POOL ERROR]', err.message);
});

function convertPlaceholders(sql) {
  let paramIndex = 1;
  let inString = false;
  let result = '';
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (char === "'") {
      inString = !inString;
      result += char;
    } else if (char === '?' && !inString) {
      result += `$${paramIndex++}`;
    } else {
      result += char;
    }
  }
  return result;
}

function convertSqlDialect(sql) {
  return sql
    .replace(/\bNOW\(\)/gi, 'CURRENT_TIMESTAMP')
    .replace(/\bCURDATE\(\)/gi, 'CURRENT_DATE');
}

const db = {
  pool,
  query: async (sql, params = []) => {
    let convertedSql = convertPlaceholders(convertSqlDialect(sql));
    
    const isInsert = /^\s*INSERT\s+INTO/i.test(sql);
    if (isInsert && !/RETURNING/i.test(convertedSql)) {
      convertedSql += ' RETURNING id';
    }

    const res = await pool.query(convertedSql, params);
    
    const insertId = res.rows && res.rows[0] && res.rows[0].id ? res.rows[0].id : null;
    const resultHeader = {
      affectedRows: res.rowCount,
      insertId: insertId,
      rowCount: res.rowCount
    };

    const firstElement = isInsert || /^\s*(UPDATE|DELETE)\s+/i.test(sql) ? resultHeader : res.rows;
    return [firstElement, res.fields];
  },
  execute: async (sql, params = []) => {
    return db.query(sql, params);
  }
};

module.exports = db;
