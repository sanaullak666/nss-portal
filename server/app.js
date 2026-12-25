const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const fs = require('fs');
const path = require('path');

const { validateEnv } = require('./config/env');
validateEnv({ requireSessionSecret: true, requireAadhaarKey: true });

const db = require('./config/database');
const UserModel = require('./models/userModel');
const { cacheGetOrSet } = require('./config/redis');
const { getSyncVersion } = require('./utils/syncState');
const { verifyVapidSetup } = require('./services/pushService');
verifyVapidSetup().catch((err) => {
  console.error('[VAPID STARTUP CHECK ERROR]', err?.message || err);
});

const app = express();
const PORT = process.env.PORT || 3000;

// Trust Reverse Proxy for Vercel / Production deployment
app.set('trust proxy', 1);

// Security Headers (Helmet with CSP for React SPA & Google Fonts)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
        fontSrc: ["'self'", 'fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"]
      }
    }
  })
);

// Body Parsers & String Trimming Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  if (req.body) {
    for (const key in req.body) {
      if (typeof req.body[key] === 'string') {
        req.body[key] = req.body[key].trim();
      }
    }
  }
  next();
});

// Cookie Parser & PostgreSQL Serverless Session Store
app.use(cookieParser());

const sessionStore = new pgSession({
  pool: db.pool,
  tableName: 'session',
  createTableIfMissing: false,
  pruneSessionInterval: false // Disabled background timer for Vercel Serverless compatibility
});

sessionStore.on('error', (err) => {
  console.error('[SESSION STORE ERROR]', err.message);
});

const SYNC_IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

// Lightweight read-only sync endpoint mounted before rolling express-session
// so polling does NOT extend cookie expiry, update lastActivity, or hit strict rate limits.
app.get('/api/sync/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const rawCookie = req.cookies && req.cookies.nss_session_id;
  if (!rawCookie || typeof rawCookie !== 'string') {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }

  let sid = cookieParser.signedCookie(rawCookie, process.env.SESSION_SECRET);
  if (!sid && rawCookie.startsWith('s:')) {
    sid = false;
  } else if (!sid) {
    sid = rawCookie;
  }

  if (!sid) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }

  sessionStore.get(sid, async (storeErr, sess) => {
    if (storeErr) {
      console.error('Sync Version Session Store Error:', storeErr.message);
      return res.status(500).json({ success: false, error: 'Sync version check failed.' });
    }

    const sessionUser = sess && sess.user;
    if (!sessionUser || !sessionUser.id) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }

    const now = Date.now();
    if (sess.lastActivity && now - sess.lastActivity > SYNC_IDLE_TIMEOUT_MS) {
      return res.status(401).json({ success: false, error: 'Session expired.' });
    }

    try {
      const freshUser = await cacheGetOrSet(`nss:user:${sessionUser.id}`, 30, async () => {
        const u = await UserModel.findById(sessionUser.id);
        return u || null;
      });
      if (!freshUser || freshUser.status !== 'active') {
        return res.status(401).json({ success: false, error: 'Authentication required.' });
      }

      const version = await getSyncVersion();
      return res.json({ version });
    } catch (err) {
      console.error('Sync Version Error:', err.message);
      return res.status(500).json({ success: false, error: 'Sync version check failed.' });
    }
  });
});

app.use(
  session({
    key: 'nss_session_id',
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    proxy: true,
    cookie: {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000 // 24 Hours
    }
  })
);

// Dynamic Certificate Uploads Route (Served from Postgres BYTEA; requires Staff or Verified Tracking Session)
app.get('/uploads/:filename', async (req, res) => {
  const filename = path.basename(req.params.filename);
  if (!filename || filename === '.' || filename === '..') {
    return res.status(400).send('Invalid filename request.');
  }

  const isStaff =
    req.session &&
    req.session.user &&
    ['admin', 'coordinator'].includes(req.session.user.role);
  const isVerifiedStudent =
    req.session &&
    req.session.verifiedCertificates &&
    req.session.verifiedCertificates.includes(filename);

  if (!isStaff && !isVerifiedStudent) {
    return res
      .status(403)
      .send('Access Denied: Authentication or verified tracking session required to view certificate.');
  }

  try {
    const [rows] = await db.query(
      'SELECT certificate_data, certificate_mimetype FROM registrations WHERE certificate_path = ? LIMIT 1',
      [filename]
    );
    if (rows.length > 0 && rows[0].certificate_data) {
      res.setHeader('Content-Type', rows[0].certificate_mimetype || 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      return res.send(rows[0].certificate_data);
    }
  } catch (e) {
    console.error('Database certificate retrieval error:', e.message);
  }

  return res.status(404).send('Certificate file not found');
});

// Static Public Assets (logos, favicon) and Built React SPA Assets
app.use(express.static(path.join(__dirname, '../public'), { index: false }));
const clientDistPath = path.join(__dirname, '../client/dist');

if (fs.existsSync(clientDistPath)) {
  app.use(
    express.static(clientDistPath, {
      index: false,
      maxAge: '1y',
      immutable: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.endsWith('sw.js') || filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes('pwa-icons')) {
          res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
        }
      }
    })
  );
}

// API Routes
const publicApiRoutes = require('./routes/publicApiRoutes');
const apiAuthRoutes = require('./routes/apiAuthRoutes');
const coordinatorAdminRoutes = require('./routes/coordinatorAdminRoutes');
const applicantsRoutes = require('./routes/applicantsRoutes');
const portalSettingsRoutes = require('./routes/portalSettingsRoutes');
const eventsRoutes = require('./routes/eventsRoutes');
const volunteerEventsRoutes = require('./routes/volunteerEventsRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const certificatesRoutes = require('./routes/certificatesRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const announcementsRoutes = require('./routes/announcementsRoutes');
const exportsRoutes = require('./routes/exportsRoutes');
const volunteerProfileRoutes = require('./routes/volunteerProfileRoutes');
const recommendationsRoutes = require('./routes/recommendationsRoutes');
const odRoutes = require('./routes/odRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const legacyAdminRoutes = require('./routes/legacyAdminRoutes');
const notificationsController = require('./controllers/notificationsController');

app.use('/api', publicApiRoutes);
app.use('/api/auth', apiAuthRoutes);
app.use('/api/admin/coordinators', coordinatorAdminRoutes);
app.use('/api/admin/legacy-volunteers', legacyAdminRoutes);
app.use('/api/applicants', applicantsRoutes);
app.use('/api/portal-settings', portalSettingsRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/volunteer/events', volunteerEventsRoutes);
app.use('/api/volunteer/recommendations', recommendationsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/certificates', certificatesRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/exports', exportsRoutes);
app.use('/api/volunteer/profile', volunteerProfileRoutes);
app.use('/api/od', odRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/calendar', calendarRoutes);

// Cron / Scheduled Notification & Status Sync Endpoint (optional CRON_SECRET protected)
app.get('/api/cron/notifications', notificationsController.runScheduledCronDispatch);
app.post('/api/cron/notifications', notificationsController.runScheduledCronDispatch);

// Telegram Bot Webhook (secured with X-Telegram-Bot-Api-Secret-Token, no browser CSRF)
app.post('/api/telegram/webhook', notificationsController.handleTelegramWebhook);

// Vercel Cron & Supabase Keep-Alive Health Endpoint (also dispatches scheduled notifications)
app.get('/api/ping', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT 1 AS alive');
    const { dispatchScheduledNotifications } = require('./services/pushService');
    const { pingRedis } = require('./config/redis');
    const [scheduled, redis] = await Promise.all([
      dispatchScheduledNotifications().catch((err) => {
        console.error('Ping Scheduled Dispatch Error:', err?.message || err);
        return null;
      }),
      pingRedis().catch(() => ({ enabled: false, ok: false, latencyMs: null }))
    ]);
    return res.status(200).json({
      status: 'ok',
      message: 'Supabase database is active',
      result: rows,
      redis,
      scheduled,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Supabase Keep-Alive Ping Failed:', error.message);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to query Supabase database',
      error: error.message
    });
  }
});

// API 404 Handler (JSON only)
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'API endpoint not found.' });
});

// Do not serve HTML fallback for missing static assets (prevents strict MIME errors)
app.get('*', (req, res) => {
  if (
    req.path.startsWith('/assets/') ||
    req.path.startsWith('/images/') ||
    req.path.startsWith('/pwa-icons/') ||
    /\.(?:js|mjs|css|map|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|json|webmanifest)$/i.test(req.path)
  ) {
    return res.status(404).type('text/plain').send('Asset not found.');
  }

  const indexHtmlPath = path.join(clientDistPath, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.sendFile(indexHtmlPath, {
      etag: false,
      lastModified: false,
      cacheControl: false
    });
  }
  return res.status(503).send('Frontend build not found. Run `npm run build` first.');
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('SERVER ERROR LOG:', err);
  if (err.code === 'EBADCSRFTOKEN') {
    return res.status(403).json({
      success: false,
      error: 'Invalid or expired CSRF token. Please refresh and try again.'
    });
  }
  if (req.path && req.path.startsWith('/api')) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || 'Internal server error.'
    });
  }
  return res.status(err.status || 500).send('Server error');
});

// Start HTTP Server when running locally
if (require.main === module || process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`🚀 PU NSS Volunteer Management System running on http://localhost:${PORT}`);
  });
}

module.exports = app;
