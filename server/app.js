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
const { attachSessionLocals } = require('./middleware/authMiddleware');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust Reverse Proxy for Vercel / Production deployment
app.set('trust proxy', 1);

// Security Headers (Helmet with CSP for Chart.js & Google Fonts)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net"],
        styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com"],
        fontSrc: ["'self'", "fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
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

app.use(
  session({
    key: 'nss_session_id',
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true, // Refreshes session expiration on active requests
    proxy: true,
    cookie: {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000 // 24 Hours
    }
  })
);

// Inject Session Data Globally to View Templates
app.use(attachSessionLocals);

// Dynamic Certificate Uploads Route (Served from Postgres BYTEA; requires Admin or Verified Tracking Session)
app.get('/uploads/:filename', async (req, res) => {
  const filename = path.basename(req.params.filename);
  if (!filename || filename === '.' || filename === '..') {
    return res.status(400).send('Invalid filename request.');
  }

  const isAdmin = req.session && (req.session.admin || (req.session.user && ['admin', 'coordinator'].includes(req.session.user.role)));
  const isVerifiedStudent = req.session && req.session.verifiedCertificates && req.session.verifiedCertificates.includes(filename);

  if (!isAdmin && !isVerifiedStudent) {
    return res.status(403).send('Access Denied: Authentication or verified tracking session required to view certificate.');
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

// Static Asset Directories (Public assets only - uploads are protected via dynamic route above)
app.use(express.static(path.join(__dirname, '../public')));
const clientDistPath = path.join(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath, { index: false }));
}

// View Engine Setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

// Import Routes
const registrationRoutes = require('./routes/registrationRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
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

// Mount API Routes
app.use('/api', publicApiRoutes);
app.use('/api/auth', apiAuthRoutes);
app.use('/api/admin/coordinators', coordinatorAdminRoutes);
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

// Mount Legacy EJS Routes (kept working until Phase 9)
app.use('/', registrationRoutes);
app.use('/', authRoutes);
app.use('/', adminRoutes);

// Direct Redirect from /admin to /admin/dashboard or /admin/login
app.get('/admin', (req, res) => {
  if (req.session && req.session.admin) {
    return res.redirect('/admin/dashboard');
  }
  res.redirect('/admin/login');
});

// Vercel Cron & Supabase Keep-Alive Health Endpoint
app.get('/api/ping', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT 1 AS alive');
    return res.status(200).json({
      status: 'ok',
      message: 'Supabase database is active',
      result: rows,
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

// API 404 Handler (never render HTML for /api/*)
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'API endpoint not found.' });
});

// 404 Page Not Found Handler
app.use((req, res) => {
  if (fs.existsSync(path.join(clientDistPath, 'index.html')) && req.accepts('html') && !req.path.startsWith('/admin')) {
    return res.sendFile(path.join(clientDistPath, 'index.html'));
  }
  res.status(404).render('404', { title: '404 - Page Not Found | PU NSS Portal' });
});

// 500 & CSRF Server Error Handler
app.use((err, req, res, next) => {
  console.error('SERVER ERROR LOG:', err);
  const isApi = req.path && req.path.startsWith('/api');
  if (err.code === 'EBADCSRFTOKEN') {
    if (isApi) {
      return res.status(403).json({ success: false, error: 'Invalid or expired CSRF token. Please refresh and try again.' });
    }
    if (req.path && req.path.startsWith('/admin')) {
      return res.redirect('/admin/login?error=Session+expired.+Please+log+in+again.');
    }
    return res.status(403).render('403', { title: '403 - Invalid Token | PU NSS Portal' });
  }
  if (isApi) {
    return res.status(err.status || 500).json({ success: false, error: err.message || 'Internal server error.' });
  }
  res.status(500).render('500', { title: '500 - Server Error | PU NSS Portal' });
});

// Start HTTP Server when running locally
if (require.main === module || process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`🚀 PU NSS Volunteer Registration Portal running on http://localhost:${PORT}`);
  });
}

module.exports = app;
