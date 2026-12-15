const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, ensureStorageDirs } = require('./store');

const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const COOKIE_NAME = 'fluxogo_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias

const loginAttempts = new Map();

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyHash(password, salt, expectedHash) {
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function loadAuthConfig() {
  ensureStorageDirs();
  if (fs.existsSync(AUTH_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      if (parsed && parsed.sessionSecret) {
        return parsed;
      }
    } catch (_) {}
  }

  const initialUser = (process.env.ADMIN_USER || 'admin').trim();
  const envPass = process.env.ADMIN_PASS ? String(process.env.ADMIN_PASS) : '';
  const initialPass = envPass || 'fluxogo2026';
  const { salt, hash } = hashPassword(initialPass);

  const config = {
    username: initialUser,
    passwordSalt: salt,
    passwordHash: hash,
    isDefaultPassword: !envPass,
    sessionSecret: crypto.randomBytes(32).toString('hex'),
    updatedAt: new Date().toISOString(),
  };

  saveAuthConfig(config);
  return config;
}

function saveAuthConfig(config) {
  ensureStorageDirs();
  const tmp = `${AUTH_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmp, AUTH_FILE);
}

function checkLoginRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = loginAttempts.get(ip) || { count: 0, start: now };
  if (now - entry.start > windowMs) {
    entry.count = 0;
    entry.start = now;
  }
  if (entry.count >= 12) {
    return false;
  }
  return true;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = loginAttempts.get(ip) || { count: 0, start: now };
  if (now - entry.start > windowMs) {
    entry.count = 1;
    entry.start = now;
  } else {
    entry.count += 1;
  }
  loginAttempts.set(ip, entry);
}

function clearLoginAttempts(ip) {
  loginAttempts.delete(ip);
}

function verifyCredentials(username, password) {
  const config = loadAuthConfig();
  const userInput = String(username || '').trim();
  const passInput = String(password || '');

  // Se ADMIN_USER e ADMIN_PASS vierem no ambiente e nunca houve troca manual, permite também sincronizar
  const validUser = userInput === config.username || (process.env.ADMIN_USER && userInput === process.env.ADMIN_USER.trim());
  if (!validUser) return false;

  if (verifyHash(passInput, config.passwordSalt, config.passwordHash)) {
    return true;
  }

  // Caso o usuário tenha atualizado ADMIN_PASS nas variáveis do Docker sem apagar admin-auth.json
  if (process.env.ADMIN_PASS && config.isDefaultPassword) {
    const envBuf = Buffer.from(String(process.env.ADMIN_PASS));
    const inputBuf = Buffer.from(passInput);
    if (envBuf.length === inputBuf.length && crypto.timingSafeEqual(envBuf, inputBuf)) {
      return true;
    }
  }

  return false;
}

function updateCredentials({ currentPassword, newUsername, newPassword }) {
  const config = loadAuthConfig();
  if (!verifyHash(currentPassword, config.passwordSalt, config.passwordHash)) {
    return { ok: false, error: 'Senha atual incorreta.' };
  }
  const cleanUser = String(newUsername || config.username).trim();
  if (cleanUser.length < 3) {
    return { ok: false, error: 'Usuário deve ter pelo menos 3 caracteres.' };
  }
  if (newPassword && String(newPassword).length < 6) {
    return { ok: false, error: 'Nova senha deve ter pelo menos 6 caracteres.' };
  }

  config.username = cleanUser;
  if (newPassword) {
    const { salt, hash } = hashPassword(newPassword);
    config.passwordSalt = salt;
    config.passwordHash = hash;
    config.isDefaultPassword = false;
  }
  config.updatedAt = new Date().toISOString();
  saveAuthConfig(config);
  return { ok: true, username: config.username };
}

function signToken(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload || !payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const result = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) result[k] = decodeURIComponent(v);
    }
  });
  return result;
}

function createSessionCookie(req, res, username) {
  const config = loadAuthConfig();
  const token = signToken(
    { u: username, exp: Date.now() + SESSION_TTL_MS },
    config.sessionSecret
  );
  const isSecure = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function getAuthenticatedSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const config = loadAuthConfig();
  const payload = verifyToken(token, config.sessionSecret);
  if (!payload) return null;
  return {
    username: payload.u,
    isDefaultPassword: Boolean(config.isDefaultPassword),
  };
}

function requireAdmin(req, res, next) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    return res.status(401).json({ ok: false, error: 'Sessão expirada ou não autenticada.' });
  }
  req.adminSession = session;
  next();
}

module.exports = {
  loadAuthConfig,
  verifyCredentials,
  updateCredentials,
  createSessionCookie,
  clearSessionCookie,
  getAuthenticatedSession,
  requireAdmin,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginAttempts,
};
