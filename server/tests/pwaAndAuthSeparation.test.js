const assert = require('assert');
const http = require('http');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const app = require('../app');

function requestApp(server, method, urlPath, { body = null, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path: urlPath,
        method,
        headers: {
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8')
          });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function runTests() {
  let server;
  let tempUsers = [];
  let cookieJar = '';

  try {
    console.log('1. Starting Express app on ephemeral port (VERCEL=1, DB_POOL_MAX=1)...');
    server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    console.log('2. Verifying unified NSS PU manifest, icons, offline page, and service worker...');
    const manRes = await requestApp(server, 'GET', '/manifest.webmanifest');
    assert.strictEqual(manRes.status, 200, 'manifest must return 200');
    assert(
      String(manRes.headers['content-type'] || '').includes('application/manifest+json'),
      'manifest must serve application/manifest+json'
    );
    const manifest = JSON.parse(manRes.text);
    assert.strictEqual(manifest.name, 'NSS PU');
    assert.strictEqual(manifest.short_name, 'NSS PU');
    assert.strictEqual(manifest.start_url, '/');
    assert.strictEqual(manifest.scope, '/');
    assert.strictEqual(manifest.display, 'standalone');
    assert(manifest.icons.length >= 3, 'NSS PU must expose 192, 512, and maskable 512 icons');

    for (const icon of manifest.icons) {
      const iconRes = await requestApp(server, 'GET', icon.src);
      assert.strictEqual(iconRes.status, 200, `${icon.src} must return 200`);
      assert(String(iconRes.headers['content-type'] || '').includes('image/png'), `${icon.src} must be image/png`);
    }

    const swRes = await requestApp(server, 'GET', '/sw.js');
    assert.strictEqual(swRes.status, 200);
    assert(String(swRes.headers['cache-control'] || '').includes('no-cache'));
    assert(swRes.text.includes("url.pathname.startsWith('/api/')"), 'SW must exclude /api/ from caching');
    assert(swRes.text.includes('/offline.html'), 'SW must fallback to /offline.html');

    const offRes = await requestApp(server, 'GET', '/offline.html');
    assert.strictEqual(offRes.status, 200);
    assert(offRes.text.includes('NSS PU'), 'Offline page must show NSS PU branding');

    const homeHtml = await requestApp(server, 'GET', '/');
    assert.strictEqual(homeHtml.status, 200);
    assert(homeHtml.text.includes('href="/manifest.webmanifest"'));
    assert(homeHtml.text.includes('<title>NSS PU'));

    console.log('3. Testing unified /api/auth/login + RBAC enforcement across roles...');
    const pwHash = await bcrypt.hash('TestPass@123', 10);
    const ts = Date.now();
    const [insVol] = await db.query(
      `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, ?, ?, 'volunteer', 'UNIT 1', 'active', FALSE)`,
      ['Test Vol', `__pwa_vol_${ts}@pondiuni.ac.in`, `pwa_vol_${ts}`, pwHash]
    );
    tempUsers.push({ id: insVol.insertId, email: `__pwa_vol_${ts}@pondiuni.ac.in`, username: `pwa_vol_${ts}` });

    const csrfRes = await requestApp(server, 'GET', '/api/csrf-token');
    assert.strictEqual(csrfRes.status, 200);
    const { csrfToken } = JSON.parse(csrfRes.text);
    cookieJar = (csrfRes.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');

    // Multi-tab check: a second /api/csrf-token call with the same cookie jar must reuse the valid token
    const csrfRes2 = await requestApp(server, 'GET', '/api/csrf-token', {
      headers: { Cookie: cookieJar }
    });
    assert.strictEqual(csrfRes2.status, 200);
    assert.strictEqual(
      JSON.parse(csrfRes2.text).csrfToken,
      csrfToken,
      'Second /api/csrf-token request must preserve existing valid token instead of invalidating open tabs'
    );

    const loginOk = await requestApp(server, 'POST', '/api/auth/login', {
      body: { identifier: tempUsers[0].email, password: 'TestPass@123' },
      headers: { 'X-CSRF-Token': csrfToken, Cookie: cookieJar }
    });
    assert.strictEqual(loginOk.status, 200, `Unified login must succeed for volunteer, got ${loginOk.text}`);
    const parsed = JSON.parse(loginOk.text);
    assert.strictEqual(parsed.user.role, 'volunteer');

    const volCookies = (loginOk.headers['set-cookie'] || []).map((c) => c.split(';')[0]);
    const volJar = [...cookieJar.split('; ').filter(Boolean), ...volCookies].join('; ');

    // Backend RBAC remains strict even with unified login
    const coordBlocked = await requestApp(server, 'GET', '/api/dashboard/coordinator', {
      headers: { Cookie: volJar }
    });
    assert.strictEqual(coordBlocked.status, 403);

    const adminBlocked = await requestApp(server, 'GET', '/api/admin/coordinators', {
      headers: { Cookie: volJar }
    });
    assert.strictEqual(adminBlocked.status, 403);

    console.log('ALL UNIFIED NSS PU PWA & AUTH TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (tempUsers.length > 0) {
      await db.query('DELETE FROM audit_logs WHERE performed_by = ANY(?)', [
        tempUsers.flatMap((u) => [u.email, u.username])
      ]).catch(() => {});
      await db.query('DELETE FROM users WHERE id = ANY(?)', [tempUsers.map((u) => u.id)]).catch(() => {});
    }
    if (server) {
      await new Promise((r) => server.close(r));
    }
    await db.pool.end().catch(() => {});
  }
}

runTests().catch(async (err) => {
  console.error('NSS PU TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch {}
  process.exit(1);
});
