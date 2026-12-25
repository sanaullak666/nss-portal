const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEFAULT_TIMEOUT_MS = parseInt(process.env.REDIS_TIMEOUT_MS || '2500', 10);

// Tiny L1 in-memory cache per warm serverless instance to eliminate redundant Upstash REST round-trips
const L1_MAX_ENTRIES = 250;
const l1Store = new Map();

function l1Eligible(key) {
  // Never keep per-user auth/status records in L1 memory across instances so admin suspensions apply instantly
  return typeof key === 'string' && !key.startsWith('nss:user:');
}

function l1Get(key) {
  if (!l1Eligible(key)) return null;
  const entry = l1Store.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    l1Store.delete(key);
    return null;
  }
  return entry.value;
}

function l1Set(key, value, ttlSeconds) {
  if (!l1Eligible(key) || value === undefined || value === null) return;
  if (l1Store.size >= L1_MAX_ENTRIES) {
    const firstKey = l1Store.keys().next().value;
    if (firstKey !== undefined) l1Store.delete(firstKey);
  }
  const l1TtlMs = Math.min(Math.max(1000, (parseInt(ttlSeconds, 10) || 10) * 1000), 4000);
  l1Store.set(key, { value, expiresAt: Date.now() + l1TtlMs });
}

function l1Del(...keys) {
  for (const k of keys) {
    if (k) l1Store.delete(k);
  }
}

function getRedisCredentials() {
  if (process.env.REDIS_DISABLED === 'true') {
    return { url: '', token: '', enabled: false };
  }
  const url = String(
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = String(
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
  ).trim();

  return {
    url,
    token,
    enabled: Boolean(url && token && typeof fetch === 'function')
  };
}

function isRedisEnabled() {
  return getRedisCredentials().enabled;
}

async function fetchWithTimeout(endpoint, options, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(endpoint, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function redisCommand(args) {
  const { url, token, enabled } = getRedisCredentials();
  if (!enabled || !Array.isArray(args) || args.length === 0) return null;

  try {
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.error) return null;
    return data ? data.result : null;
  } catch (err) {
    return null;
  }
}

async function redisPipeline(commands) {
  const { url, token, enabled } = getRedisCredentials();
  if (!enabled || !Array.isArray(commands) || commands.length === 0) return null;

  try {
    const res = await fetchWithTimeout(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(commands)
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;
    return data.map((entry) => (entry && !entry.error ? entry.result : null));
  } catch (err) {
    return null;
  }
}

async function cacheGetJson(key) {
  const raw = await redisCommand(['GET', key]);
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

async function cacheSetJson(key, value, ttlSeconds = 60) {
  if (!isRedisEnabled() || value === undefined) return false;
  try {
    const payload = JSON.stringify(value);
    const ttl = Math.max(1, parseInt(ttlSeconds, 10) || 60);
    const res = await redisCommand(['SET', key, payload, 'EX', ttl]);
    return res === 'OK';
  } catch (err) {
    return false;
  }
}

async function cacheGetOrSet(key, ttlSeconds, fetcher) {
  const l1Hit = l1Get(key);
  if (l1Hit !== null) {
    return l1Hit;
  }
  if (!isRedisEnabled()) {
    const freshNoRedis = await fetcher();
    if (freshNoRedis !== undefined && freshNoRedis !== null) {
      l1Set(key, freshNoRedis, ttlSeconds);
    }
    return freshNoRedis;
  }
  const cached = await cacheGetJson(key);
  if (cached !== null) {
    l1Set(key, cached, ttlSeconds);
    return cached;
  }
  const fresh = await fetcher();
  if (fresh !== undefined && fresh !== null) {
    l1Set(key, fresh, ttlSeconds);
    // Non-fatal cache write
    await cacheSetJson(key, fresh, ttlSeconds).catch(() => {});
  }
  return fresh;
}

async function cacheDel(...keys) {
  const clean = keys.filter(Boolean);
  l1Del(...clean);
  if (!clean.length || !isRedisEnabled()) return 0;
  const res = await redisCommand(['DEL', ...clean]);
  return Number(res || 0);
}

async function cacheVersion(namespace) {
  if (!isRedisEnabled()) return '0';
  const verKey = `nss:ver:${namespace}`;
  const l1Ver = l1Get(verKey);
  if (l1Ver !== null) return String(l1Ver);
  const ver = await redisCommand(['GET', verKey]);
  const out = ver ? String(ver) : '1';
  l1Set(verKey, out, 2);
  return out;
}

async function cacheBumpVersion(namespace) {
  l1Del(`nss:ver:${namespace}`);
  l1Store.clear();
  if (!isRedisEnabled()) return null;
  return redisCommand(['INCR', `nss:ver:${namespace}`]);
}

async function cacheBumpVersions(...namespaces) {
  const unique = Array.from(new Set(namespaces.filter(Boolean)));
  if (unique.length === 0) return [];
  for (const ns of unique) {
    l1Del(`nss:ver:${ns}`);
  }
  l1Store.clear();
  if (!isRedisEnabled()) return [];
  if (unique.length === 1) {
    const res = await redisCommand(['INCR', `nss:ver:${unique[0]}`]);
    return [res];
  }
  return redisPipeline(unique.map((ns) => ['INCR', `nss:ver:${ns}`]));
}

async function incrementRateLimit(key, windowSeconds) {
  if (!isRedisEnabled()) return null;
  const win = Math.max(1, parseInt(windowSeconds, 10) || 60);
  const results = await redisPipeline([
    ['INCR', key],
    ['TTL', key]
  ]);
  if (!results) return null;

  const count = Number(results[0] || 0);
  let ttl = Number(results[1]);
  if (ttl < 0 || ttl > win) {
    await redisCommand(['EXPIRE', key, win]);
    ttl = win;
  }
  return { count, ttlSeconds: ttl };
}

async function pingRedis() {
  if (!isRedisEnabled()) {
    return { enabled: false, ok: false, latencyMs: null };
  }
  const started = Date.now();
  const pong = await redisCommand(['PING']);
  return {
    enabled: true,
    ok: pong === 'PONG',
    latencyMs: Date.now() - started
  };
}

async function invalidateUserCache(userId) {
  if (!userId) return 0;
  return cacheDel(`nss:user:${userId}`, `nss:vol:by_user:${userId}`);
}

async function tryAcquireLock(lockKey, ttlSeconds = 30) {
  if (!isRedisEnabled()) return true;
  const ttl = Math.max(1, parseInt(ttlSeconds, 10) || 30);
  const res = await redisCommand(['SET', lockKey, '1', 'EX', ttl, 'NX']);
  // Allow execution if Redis returned null on error or succeeded with 'OK'
  if (res === 'OK') return true;
  if (res === null) {
    // Key already exists (null reply from SET NX)
    return false;
  }
  return false;
}

module.exports = {
  isRedisEnabled,
  redisCommand,
  redisPipeline,
  cacheGetJson,
  cacheSetJson,
  cacheGetOrSet,
  cacheDel,
  cacheVersion,
  cacheBumpVersion,
  cacheBumpVersions,
  incrementRateLimit,
  invalidateUserCache,
  tryAcquireLock,
  pingRedis
};
