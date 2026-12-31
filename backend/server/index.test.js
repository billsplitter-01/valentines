import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';

const serverDirectory = new URL('.', import.meta.url);
const password = 'test-password-123';
const salt = crypto.randomBytes(16);
const passwordHash = `scrypt$${salt.toString('hex')}$${crypto.scryptSync(password, salt, 64).toString('hex')}`;
let server;
let baseUrl;

async function getFreePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

before(async () => {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: new URL('..', serverDirectory),
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      NODE_ENV: 'test',
      PORT: String(port),
      ADMIN_USERNAME: 'test-admin',
      ADMIN_PASSWORD_HASH: passwordHash,
      MONGODB_URI: '',
      SUPABASE_DATABASE_URL: '',
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
      ALLOWED_ORIGINS: 'http://localhost:3001,http://localhost:5173'
    },
    stdio: 'ignore'
  });

  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`Test API exited with code ${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  server.kill();
  throw new Error('Test API did not start in time');
});

after(async () => {
  if (!server || server.exitCode !== null) return;
  const exited = once(server, 'exit');
  server.kill();
  await exited;
});

test('public editor routes are available without an authenticated session', async () => {
  const me = await fetch(`${baseUrl}/api/admin/me`);
  const draft = await fetch(`${baseUrl}/api/configuration/draft`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rooms: [{
        id: 1,
        title: 'Chapter',
        year: '2026',
        photos: ['one.jpg', 'two.jpg', 'three.jpg', 'four.jpg']
      }]
    })
  });
  const upload = await fetch(`${baseUrl}/api/upload`, { method: 'POST' });
  const signature = await fetch(`${baseUrl}/api/media-signature`, { method: 'POST' });

  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { authenticated: false, configured: true });
  assert.equal(draft.status, 400);
  assert.equal(upload.status, 400);
  assert.equal(signature.status, 503);
});

test('login issues a secure session, validates publishing, and supports logout', async () => {
  const badLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'test-admin', password: 'wrong-password' })
  });
  assert.equal(badLogin.status, 401);

  const login = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3001' },
    body: JSON.stringify({ username: 'test-admin', password })
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  const sessionCookie = cookie.split(';')[0];

  const tooManyPhotos = await fetch(`${baseUrl}/api/configuration/draft`, {
    method: 'PUT',
    headers: { Cookie: sessionCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rooms: [{
        id: 1,
        title: 'Chapter',
        year: '2026',
        photos: ['one.jpg', 'two.jpg', 'three.jpg', 'four.jpg']
      }]
    })
  });
  assert.equal(tooManyPhotos.status, 400);

  const videoForm = new FormData();
  videoForm.append('file', new Blob(['not a real video'], { type: 'video/mp4' }), 'clip.mp4');
  const videoUpload = await fetch(`${baseUrl}/api/upload`, {
    method: 'POST',
    headers: { Cookie: sessionCookie, Origin: 'http://localhost:3001' },
    body: videoForm
  });
  assert.equal(videoUpload.status, 415);

  const me = await fetch(`${baseUrl}/api/admin/me`, { headers: { Cookie: sessionCookie } });
  assert.equal(me.status, 200);
  const sessionStatus = await me.json();
  assert.equal(sessionStatus.authenticated, true);
  assert.equal(sessionStatus.configured, true);
  assert.ok(sessionStatus.expiresAt > Date.now());

  const forbiddenOrigin = await fetch(`${baseUrl}/api/admin/me`, {
    headers: { Cookie: sessionCookie, Origin: 'https://attacker.example' }
  });
  assert.equal(forbiddenOrigin.status, 403);

  const invalidPublish = await fetch(`${baseUrl}/api/configuration/publish`, {
    method: 'POST',
    headers: { Cookie: sessionCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ rooms: [] })
  });
  assert.equal(invalidPublish.status, 422);

  const logout = await fetch(`${baseUrl}/api/admin/auth/logout`, {
    method: 'POST',
    headers: { Cookie: sessionCookie }
  });
  assert.equal(logout.status, 200);
  const expiredSession = await fetch(`${baseUrl}/api/admin/me`, { headers: { Cookie: sessionCookie } });
  assert.equal(expiredSession.status, 200);
  assert.deepEqual(await expiredSession.json(), { authenticated: false, configured: true });
});
