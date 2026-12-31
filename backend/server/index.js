import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'crypto';
import { promisify } from 'util';
import { v2 as cloudinary } from 'cloudinary';
import mongoose from 'mongoose';
import pg from 'pg';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverFile = fileURLToPath(import.meta.url);
dotenv.config({ path: path.join(serverDirectory, '.env') });

const app = express();
const scrypt = promisify(crypto.scrypt);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});
const sessionDurationMs = 8 * 60 * 60 * 1000;
const loginAttempts = new Map();
const revokedSessionTokens = new Set();
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || 'http://localhost:3001,http://127.0.0.1:3001,http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean));

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
});

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));
app.use(express.json({ limit: '2mb' }));

const postgres = process.env.SUPABASE_DATABASE_URL ? new pg.Pool({
  connectionString: process.env.SUPABASE_DATABASE_URL,
  ssl: { rejectUnauthorized: false }
}) : null;

async function initPostgres() {
  if (!postgres) return false;
  await postgres.query(`CREATE TABLE IF NOT EXISTS site_configuration (
    key text PRIMARY KEY,
    draft jsonb NOT NULL DEFAULT '{}'::jsonb,
    published jsonb NOT NULL DEFAULT '{}'::jsonb,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  return true;
}

const configurationSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  draft: { type: mongoose.Schema.Types.Mixed, default: {} },
  published: { type: mongoose.Schema.Types.Mixed, default: {} },
  publishedAt: Date
}, { timestamps: true });

const Configuration = mongoose.models.Configuration || mongoose.model('Configuration', configurationSchema);

function getMongoDatabaseName(uri) {
  const databaseName = new URL(uri).pathname.replace(/^\/+/, '');
  return databaseName ? decodeURIComponent(databaseName) : 'seven_chapters';
}

async function connectMongo() {
  if (!process.env.MONGODB_URI) return false;
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: getMongoDatabaseName(process.env.MONGODB_URI),
    serverSelectionTimeoutMS: 10000
  });
  return true;
}

function signCloudinaryAudioUrl(url) {
  if (typeof url !== 'string' || !url.includes('/video/upload/') || url.includes('/s--')) return url;
  const pathname = url.split('?')[0].replace(/^https?:\/\/[^/]+/, '');
  const match = pathname.match(/\/video\/upload\/(?:v\d+\/)?(.+)\.([a-z\d]+)$/i);
  if (!match) return url;
  return cloudinary.url(match[1], {
    resource_type: 'video',
    type: 'upload',
    sign_url: true,
    secure: true,
    format: match[2]
  });
}

function signConfigurationAudioUrls(configuration) {
  const normalized = normalizeConfigurationMedia(configuration);
  if (!normalized || typeof normalized !== 'object') return normalized;
  const signed = normalized;
  signed.defaultMusicUrl = signCloudinaryAudioUrl(signed.defaultMusicUrl);
  if (Array.isArray(signed.rooms)) {
    signed.rooms.forEach(room => {
      room.musicUrl = signCloudinaryAudioUrl(room.musicUrl);
      if (room.gift) room.gift.audioUrl = signCloudinaryAudioUrl(room.gift.audioUrl);
    });
  }
  return signed;
}

let supabaseConnected = false;
let dataStoreInitialization;

function getSessionToken(req) {
  const cookie = req.headers.cookie || '';
  const tokenCookie = cookie.split(';').map(value => value.trim()).find(value => value.startsWith('chapters_admin='));
  return tokenCookie ? tokenCookie.slice('chapters_admin='.length) : '';
}

function getAdminSessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD_HASH || '';
}

function createAdminSession(expiresAt) {
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${expiresAt}.${nonce}`;
  const signature = crypto.createHmac('sha256', getAdminSessionSecret()).update(payload).digest('hex');
  return `${payload}.${signature}`;
}

function verifyAdminSession(token) {
  if (!token || revokedSessionTokens.has(token) || !getAdminSessionSecret()) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || !/^[a-f\d]{32}$/i.test(parts[1]) || !/^[a-f\d]{64}$/i.test(parts[2])) {
    return null;
  }
  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSignature = crypto.createHmac('sha256', getAdminSessionSecret()).update(payload).digest();
  const suppliedSignature = Buffer.from(parts[2], 'hex');
  if (suppliedSignature.length !== expectedSignature.length || !crypto.timingSafeEqual(suppliedSignature, expectedSignature)) {
    return null;
  }
  const expiresAt = Number(parts[0]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return null;
  return { expiresAt };
}

function isAllowedOrigin(req) {
  const origin = req.get('origin');
  return !origin || allowedOrigins.has(origin);
}

function requireAdmin(req, res, next) {
  if (!isAllowedOrigin(req)) return res.status(403).json({ error: 'Request origin is not allowed' });
  req.adminSessionToken = getSessionToken(req);
  next();
}

function validateConfiguration(configuration, requirePublishedContent = false) {
  const errors = [];
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    return ['Configuration must be a JSON object'];
  }
  if (!Array.isArray(configuration.rooms)) {
    errors.push('Rooms must be an array');
    return errors;
  }

  if (configuration.rooms.length > 30) errors.push('A configuration can contain at most 30 rooms');
  if (requirePublishedContent && configuration.rooms.length === 0) errors.push('Add at least one room before publishing');

  const roomIds = new Set();
  configuration.rooms.forEach((room, index) => {
    if (!room || typeof room !== 'object' || Array.isArray(room)) {
      errors.push(`Room ${index + 1} must be an object`);
      return;
    }
    if (!Number.isInteger(room.id) || room.id < 1 || roomIds.has(room.id)) {
      errors.push(`Room ${index + 1} must have a unique positive integer id`);
    } else {
      roomIds.add(room.id);
    }
    if (typeof room.title !== 'string' || room.title.trim().length === 0 || room.title.length > 160) {
      errors.push(`Room ${index + 1} needs a title of 1 to 160 characters`);
    }
    if (typeof room.year !== 'string' || room.year.length > 40) {
      errors.push(`Room ${index + 1} needs a year label of at most 40 characters`);
    }
    if (room.photos !== undefined && (!Array.isArray(room.photos) || room.photos.length > 3)) {
      errors.push(`Room ${index + 1} can contain at most 3 photos`);
    }
  });
  if (requirePublishedContent && !configuration.rooms.some(room => room && room.enabled !== false)) {
    errors.push('Enable at least one room before publishing');
  }
  return errors;
}

function normalizeConfigurationMedia(configuration) {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) return configuration;
  const normalized = JSON.parse(JSON.stringify(configuration));
  if (Array.isArray(normalized.rooms)) {
    normalized.rooms.forEach(room => {
      if (Array.isArray(room.photos)) {
        room.photos = room.photos.filter(photo => photo && (typeof photo === 'string' || photo.url));
      }
    });
  }
  return normalized;
}

function adminAuthenticationConfigured() {
  const [scheme, salt, hash] = String(process.env.ADMIN_PASSWORD_HASH || '').split('$');
  return Boolean(
    process.env.ADMIN_USERNAME &&
    scheme === 'scrypt' &&
    /^[a-f\d]{32,128}$/i.test(salt || '') &&
    /^[a-f\d]{128}$/i.test(hash || '')
  );
}

app.post('/api/admin/auth/login', async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const attempts = (loginAttempts.get(ip) || []).filter(timestamp => timestamp > now - 15 * 60 * 1000);
  if (attempts.length >= 10) {
    res.set('Retry-After', '900');
    return res.status(429).json({ error: 'Too many login attempts. Try again in 15 minutes.' });
  }
  if (!isAllowedOrigin(req)) return res.status(403).json({ error: 'Request origin is not allowed' });
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
    return res.status(503).json({ error: 'Admin authentication is not configured on the server' });
  }

  const { username, password } = req.body || {};
  const [scheme, salt, expectedHash] = String(process.env.ADMIN_PASSWORD_HASH).split('$');
  if (scheme !== 'scrypt' || !/^[a-f\d]{32,128}$/i.test(salt || '') || !/^[a-f\d]{128}$/i.test(expectedHash || '')) {
    return res.status(503).json({ error: 'Admin password hash is not configured correctly' });
  }
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 128 || password.length > 1024) {
    loginAttempts.set(ip, [...attempts, now]);
    return res.status(401).json({ error: 'Username or password is incorrect' });
  }

  const passwordHash = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  const passwordMatches = crypto.timingSafeEqual(passwordHash, Buffer.from(expectedHash, 'hex'));
  if (username !== process.env.ADMIN_USERNAME || !passwordMatches) {
    loginAttempts.set(ip, [...attempts, now]);
    return res.status(401).json({ error: 'Username or password is incorrect' });
  }

  loginAttempts.delete(ip);
  const expiresAt = now + sessionDurationMs;
  const token = createAdminSession(expiresAt);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.set('Set-Cookie', `chapters_admin=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${sessionDurationMs / 1000}${secure}`);
  res.json({ authenticated: true, expiresAt });
});

app.post('/api/admin/auth/logout', requireAdmin, (req, res) => {
  revokedSessionTokens.add(req.adminSessionToken);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.set('Set-Cookie', `chapters_admin=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure}`);
  res.json({ loggedOut: true });
});

app.get('/api/admin/me', (req, res) => {
  if (!isAllowedOrigin(req)) return res.status(403).json({ error: 'Request origin is not allowed' });
  const configured = adminAuthenticationConfigured();
  const token = getSessionToken(req);
  const session = verifyAdminSession(token);
  if (!session) return res.json({ authenticated: false, configured });
  res.json({ authenticated: true, configured, expiresAt: session.expiresAt });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    cloudinary: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
    mongodb: mongoose.connection.readyState === 1,
    mongodbDatabase: mongoose.connection.name || null,
    supabase: supabaseConnected
  });
});

app.get('/api/configuration', async (_req, res) => {
  try {
    if (!supabaseConnected) {
      const configuration = await Configuration.findOne({ key: 'main' }).lean();
      return res.json({ published: signConfigurationAudioUrls(configuration?.published || null) });
    }
    const result = await postgres.query("SELECT published FROM site_configuration WHERE key = 'main'");
    res.json({ published: signConfigurationAudioUrls(result.rows[0]?.published || null) });
  } catch (error) {
    res.status(500).json({ error: 'Could not load configuration', detail: error.message });
  }
});

app.put('/api/configuration/draft', requireAdmin, async (req, res) => {
  const normalizedConfiguration = normalizeConfigurationMedia(req.body);
  const errors = validateConfiguration(normalizedConfiguration);
  if (errors.length) return res.status(400).json({ error: 'Invalid configuration', details: errors });
  try {
    if (!supabaseConnected) {
      const configuration = await Configuration.findOneAndUpdate({ key: 'main' }, { $set: { draft: normalizedConfiguration } }, { upsert: true, new: true }).lean();
      return res.json({ saved: true, updatedAt: configuration.updatedAt });
    }
    const result = await postgres.query(`INSERT INTO site_configuration (key, draft, updated_at)
      VALUES ('main', $1::jsonb, now())
      ON CONFLICT (key) DO UPDATE SET draft = EXCLUDED.draft, updated_at = now()
      RETURNING updated_at`, [JSON.stringify(normalizedConfiguration)]);
    res.json({ saved: true, updatedAt: result.rows[0].updated_at });
  } catch (error) {
    res.status(500).json({ error: 'Could not save draft', detail: error.message });
  }
});

app.post('/api/configuration/publish', requireAdmin, async (req, res) => {
  const normalizedConfiguration = normalizeConfigurationMedia(req.body);
  const errors = validateConfiguration(normalizedConfiguration, true);
  if (errors.length) return res.status(422).json({ error: 'Configuration is not ready to publish', details: errors });
  try {
    if (!supabaseConnected) {
      const configuration = await Configuration.findOneAndUpdate({ key: 'main' }, { $set: { draft: normalizedConfiguration, published: normalizedConfiguration, publishedAt: new Date() } }, { upsert: true, new: true }).lean();
      return res.json({ published: true, publishedAt: configuration.publishedAt });
    }
    const result = await postgres.query(`INSERT INTO site_configuration (key, draft, published, published_at, updated_at)
      VALUES ('main', $1::jsonb, $1::jsonb, now(), now())
      ON CONFLICT (key) DO UPDATE SET draft = EXCLUDED.draft, published = EXCLUDED.published, published_at = now(), updated_at = now()
      RETURNING published_at`, [JSON.stringify(normalizedConfiguration)]);
    res.json({ published: true, publishedAt: result.rows[0].published_at });
  } catch (error) {
    res.status(500).json({ error: 'Could not publish configuration', detail: error.message });
  }
});

app.post('/api/upload', requireAdmin, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File is required' });
  if (!['image/', 'audio/'].some(type => req.file.mimetype.startsWith(type))) {
    return res.status(415).json({ error: 'Only image and audio uploads are supported' });
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ error: 'Cloudinary upload is not configured on the server' });
  }

  try {
    const resourceType = req.file.mimetype.startsWith('audio/') ? 'video' : 'image';

    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        resource_type: resourceType,
        format: req.file.mimetype.startsWith('audio/') ? 'wav' : undefined,
        folder: 'seven-chapters-of-us',
        use_filename: true,
        unique_filename: true
      }, (error, uploadResult) => error ? reject(error) : resolve(uploadResult));
      stream.end(req.file.buffer);
    });

    res.status(201).json({
      publicId: result.public_id,
      secureUrl: req.file.mimetype.startsWith('audio/')
        ? cloudinary.url(result.public_id, {
          resource_type: 'video',
          type: 'upload',
          sign_url: true,
          secure: true,
          format: result.format
        })
        : result.secure_url,
      resourceType: result.resource_type,
      format: result.format,
      bytes: result.bytes,
      width: result.width,
      height: result.height,
      duration: result.duration
    });
  } catch (error) {
    const detail = error.error?.message || error.message || 'Cloudinary upload rejected';
    res.status(error.http_code || 500).json({
      error: 'Upload failed',
      detail,
      httpCode: error.http_code || null,
      hint: 'The Cloudinary API key lacks upload/create permission or the account blocks uploads.'
    });
  }
});

app.post('/api/media-signature', requireAdmin, (req, res) => {
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return res.status(503).json({ error: 'Cloudinary upload is not configured on the server' });
  }
  const timestamp = Math.round(Date.now() / 1000);
  const folder = 'seven-chapters-of-us';
  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder },
    process.env.CLOUDINARY_API_SECRET
  );
  res.json({
    timestamp,
    signature,
    folder,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    nonce: crypto.randomBytes(12).toString('hex')
  });
});

const distDirectory = path.resolve(serverDirectory, '..', '..', 'frontend', 'dist');

app.use(express.static(distDirectory, {
  index: 'index.html',
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
}));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(distDirectory, 'index.html'), error => {
    if (error) next(error);
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('API request failed:', error);
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: status === 413 ? 'File exceeds the 25 MB upload limit' : 'Invalid upload request' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body exceeds the 2 MB limit' });
  }
  res.status(500).json({ error: 'The server could not complete the request' });
});

export async function initializeDataStores() {
  if (dataStoreInitialization) return dataStoreInitialization;
  dataStoreInitialization = (async () => {
  let postgresReady = false;
  if (postgres) {
    try {
      await initPostgres();
      supabaseConnected = true;
      postgresReady = true;
      console.log('Supabase PostgreSQL connected');
    } catch (error) {
      supabaseConnected = false;
      console.error(`Supabase connection failed: ${error.message}`);
    }
  }

  if (postgresReady) return;

  if (!process.env.MONGODB_URI) {
    console.log('MongoDB URI is not configured');
    return;
  }

  try {
    await connectMongo();
    console.log('MongoDB connected');
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
  }
  })();
  return dataStoreInitialization;
}

export { app };

const port = Number(process.env.PORT || 3001);

async function start() {
  app.listen(port, () => console.log(`Seven Chapters API listening on port ${port}`));
  await initializeDataStores();
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(serverFile)) {
  start();
}
