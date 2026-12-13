const assert = require('assert');
const http = require('http');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const app = require('../app');
const apiAuthController = require('../controllers/apiAuthController');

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

    console.log('2. Verifying manifests, icons, offline pages, and scoped service workers...');
    const apps = [
      { key: 'volunteer', id: '/volunteer/', name: 'PU NSS Volunteer', startUrl: '/volunteer/', scope: '/volunteer/', theme: '#1D4ED8' },
      { key: 'coordinator', id: '/coordinator/unit-leader', name: 'PU NSS Unit Leader', startUrl: '/coordinator/', scope: '/coordinator/', theme: '#15803D' },
      { key: 'admin', id: '/admin/', name: 'PU NSS Admin', startUrl: '/admin/', scope: '/admin/', theme: '#091442' }
    ];

    for (const a of apps) {
      const manRes = await requestApp(server, 'GET', `/${a.key}/manifest.webmanifest`);
      assert.strictEqual(manRes.status, 200, `${a.key} manifest must return 200`);
      assert(
        String(manRes.headers['content-type'] || '').includes('application/manifest+json'),
        `${a.key} manifest must serve application/manifest+json`
      );
      const manifest = JSON.parse(manRes.text);
      assert.strictEqual(manifest.name, a.name);
      assert.strictEqual(manifest.id, a.id);
      assert.strictEqual(manifest.start_url, a.startUrl);
      assert.strictEqual(manifest.scope, a.scope);
      assert.strictEqual(manifest.theme_color, a.theme);
      assert.strictEqual(manifest.display, 'standalone');
      assert(manifest.icons.length >= 3, `${a.key} must expose 192, 512, and maskable 512 icons`);

      for (const icon of manifest.icons) {
        const iconRes = await requestApp(server, 'GET', icon.src);
        assert.strictEqual(iconRes.status, 200, `${icon.src} must return 200`);
        assert(
          String(iconRes.headers['content-type'] || '').includes('image/png'),
          `${icon.src} must be image/png`
        );
      }

      const swRes = await requestApp(server, 'GET', `/${a.key}/sw.js`);
      assert.strictEqual(swRes.status, 200, `${a.key} SW must return 200`);
      assert(String(swRes.headers['cache-control'] || '').includes('no-cache'), `${a.key} SW must not be immutable cached`);
      assert(swRes.text.includes("url.pathname.startsWith('/api/')"), `${a.key} SW must exclude /api/ from caching`);
      assert(swRes.text.includes(`/${a.key}/offline.html`), `${a.key} SW must fallback to scoped offline page`);

      const offRes = await requestApp(server, 'GET', `/${a.key}/offline.html`);
      assert.strictEqual(offRes.status, 200);
      assert(offRes.text.includes(a.name), `${a.key} offline page must show correct app branding`);

      // Verify server HTML injection per PWA route
      const htmlRes = await requestApp(server, 'GET', a.key === 'admin' ? '/admin/pu-secret-login' : a.startUrl);
      assert.strictEqual(htmlRes.status, 200);
      assert(
        htmlRes.text.includes(`href="${a.scope}manifest.webmanifest"`),
        `HTML for ${a.key} route must inject scoped manifest link`
      );
      assert(
        htmlRes.text.includes(`<title>${a.name}`),
        `HTML for ${a.key} route must inject app title`
      );
    }

    // Verify public root '/' does NOT expose Admin/Coordinator manifests
    const homeHtml = await requestApp(server, 'GET', '/');
    assert.strictEqual(homeHtml.status, 200);
    assert(!homeHtml.text.includes('/admin/manifest.webmanifest'), 'Public home must not load admin manifest');
    assert(!homeHtml.text.includes('/coordinator/manifest.webmanifest'), 'Public home must not load coordinator manifest');

    console.log('3. Testing strict backend role login isolation & CSRF protection...');
    const pwHash = await bcrypt.hash('TestPass@123', 10);
    const ts = Date.now();
    const specs = [
      { role: 'volunteer', email: `__pwa_vol_${ts}@pondiuni.ac.in`, username: `pwa_vol_${ts}`, unit: 'UNIT 1' },
      { role: 'coordinator', email: `__pwa_coord_${ts}@pondiuni.ac.in`, username: `pwa_coord_${ts}`, unit: 'UNIT 1' },
      { role: 'admin', email: `__pwa_admin_${ts}@pondiuni.ac.in`, username: `pwa_admin_${ts}`, unit: null }
    ];

    for (const s of specs) {
      const [ins] = await db.query(
        `INSERT INTO users (name, email, username, password_hash, role, unit_number, status, must_change_password)
         VALUES (?, ?, ?, ?, ?, ?, 'active', FALSE)`,
        [`Test ${s.role}`, s.email, s.username, pwHash, s.role, s.unit]
      );
      tempUsers.push({ id: ins.insertId, ...s });
    }

    // Obtain CSRF token + cookie
    const csrfRes = await requestApp(server, 'GET', '/api/csrf-token');
    assert.strictEqual(csrfRes.status, 200);
    const { csrfToken } = JSON.parse(csrfRes.text);
    const setCookies = csrfRes.headers['set-cookie'] || [];
    cookieJar = setCookies.map((c) => c.split(';')[0]).join('; ');

    const volUser = tempUsers.find((u) => u.role === 'volunteer');
    const coordUser = tempUsers.find((u) => u.role === 'coordinator');
    const adminUser = tempUsers.find((u) => u.role === 'admin');

    // Cross-role logins MUST be blocked with 403 ROLE_MISMATCH
    const crossChecks = [
      { endpoint: '/api/auth/volunteer-login', id: adminUser.email, name: 'Admin on Volunteer endpoint' },
      { endpoint: '/api/auth/volunteer-login', id: coordUser.email, name: 'Coordinator on Volunteer endpoint' },
      { endpoint: '/api/auth/coordinator-login', id: volUser.email, name: 'Volunteer on Coordinator endpoint' },
      { endpoint: '/api/auth/coordinator-login', id: adminUser.email, name: 'Admin on Coordinator endpoint' },
      { endpoint: '/api/auth/admin-login', id: volUser.email, name: 'Volunteer on Admin endpoint' },
      { endpoint: '/api/auth/admin-login', id: coordUser.email, name: 'Coordinator on Admin endpoint' }
    ];

    for (const chk of crossChecks) {
      const r = await requestApp(server, 'POST', chk.endpoint, {
        body: { identifier: chk.id, password: 'TestPass@123' },
        headers: {
          'X-CSRF-Token': csrfToken,
          Cookie: cookieJar
        }
      });
      assert.strictEqual(r.status, 403, `${chk.name} must return 403, got ${r.status}: ${r.text}`);
      const parsed = JSON.parse(r.text);
      assert.strictEqual(parsed.code, 'ROLE_MISMATCH');
      assert(!r.text.includes('pu-secret-login'), 'Cross-role error must never leak secret admin URL');
    }

    // Volunteer logging into volunteer-login succeeds (200) and gets volunteer session cookie
    const volOk = await requestApp(server, 'POST', '/api/auth/volunteer-login', {
      body: { identifier: volUser.email, password: 'TestPass@123' },
      headers: { 'X-CSRF-Token': csrfToken, Cookie: cookieJar }
    });
    assert.strictEqual(volOk.status, 200, `Volunteer login must succeed, got ${volOk.text}`);
    const volParsed = JSON.parse(volOk.text);
    assert.strictEqual(volParsed.user.role, 'volunteer');

    const volCookies = (volOk.headers['set-cookie'] || []).map((c) => c.split(';')[0]);
    const volJar = [...cookieJar.split('; ').filter(Boolean), ...volCookies].join('; ');

    // Logged-in Volunteer MUST be blocked from Coordinator & Admin APIs (403)
    const coordApiBlocked = await requestApp(server, 'GET', '/api/dashboard/coordinator', {
      headers: { Cookie: volJar }
    });
    assert.strictEqual(coordApiBlocked.status, 403);

    const adminApiBlocked = await requestApp(server, 'GET', '/api/admin/coordinators', {
      headers: { Cookie: volJar }
    });
    assert.strictEqual(adminApiBlocked.status, 403);

    console.log('ALL 3-PWA & ROLE SEPARATION TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (tempUsers.length > 0) {
      const ids = tempUsers.map((u) => u.id);
      const emails = tempUsers.map((u) => u.email);
      await db.query('DELETE FROM audit_logs WHERE performed_by = ANY(?)', [
        [...emails, ...tempUsers.map((u) => u.username)]
      ]).catch(() => {});
      await db.query('DELETE FROM users WHERE id = ANY(?)', [ids]).catch(() => {});
    }
    if (server) {
      await new Promise((r) => server.close(r));
    }
    await db.pool.end().catch(() => {});
  }
}

runTests().catch(async (err) => {
  console.error('PWA TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch {}
  process.exit(1);
});
