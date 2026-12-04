const crypto = require("node:crypto");
const { ApiError } = require("../utils/api-error");

const SESSION_COOKIE = "cypher_sid";
const CSRF_COOKIE = "cypher_csrf";
const SESSION_TTL_DAYS = Number(process.env.SESSION_TTL_DAYS || 30);
const SESSION_TTL_MS =
  (Number.isFinite(SESSION_TTL_DAYS) && SESSION_TTL_DAYS > 0 ? SESSION_TTL_DAYS : 30) *
  24 *
  60 *
  60 *
  1000;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const sessions = new Map();

function parseCookies(rawHeader) {
  const cookies = {};

  if (!rawHeader || typeof rawHeader !== "string") {
    return cookies;
  }

  for (const part of rawHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;

    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    if (!name) continue;

    try {
      cookies[name] = decodeURIComponent(value);
    } catch (_error) {
      cookies[name] = value;
    }
  }

  return cookies;
}

function isSecureRequest() {
  return process.env.NODE_ENV === "production";
}

function buildCookie(name, value, { httpOnly = false } = {}) {
  const maxAgeSeconds = Math.max(1, Math.floor(SESSION_TTL_MS / 1000));
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (httpOnly) parts.push("HttpOnly");
  if (isSecureRequest()) parts.push("Secure");

  return parts.join("; ");
}

function createSession() {
  return {
    id: crypto.randomBytes(32).toString("base64url"),
    csrfToken: crypto.randomBytes(32).toString("base64url"),
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * Crea o recupera la sesión anónima del navegador. La cookie de sesión es
 * HttpOnly; el token CSRF se expone en una cookie legible para el patrón
 * double-submit.
 */
function ensureSession(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const existingId = cookies[SESSION_COOKIE];
  let session = existingId ? sessions.get(existingId) : null;

  if (session && session.expiresAt <= Date.now()) {
    sessions.delete(existingId);
    session = null;
  }

  if (!session) {
    session = createSession();
    sessions.set(session.id, session);

    res.append("Set-Cookie", buildCookie(SESSION_COOKIE, session.id, { httpOnly: true }));
    res.append("Set-Cookie", buildCookie(CSRF_COOKIE, session.csrfToken));
  } else {
    session.lastSeenAt = Date.now();

    if (cookies[CSRF_COOKIE] !== session.csrfToken) {
      res.append("Set-Cookie", buildCookie(CSRF_COOKIE, session.csrfToken));
    }
  }

  req.session = session;
  return next();
}

/**
 * Valida el token CSRF en operaciones que modifican estado. Los métodos
 * seguros (GET/HEAD/OPTIONS) no lo requieren.
 */
function requireCsrf(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const token =
    req.get("x-csrf-token") ||
    (req.body && typeof req.body.csrfToken === "string" ? req.body.csrfToken : "");

  if (!req.session || !token || !safeEqual(token, req.session.csrfToken)) {
    return next(new ApiError(403, "Token CSRF invalido o ausente"));
  }

  return next();
}

function getSession(req) {
  return req.session || null;
}

function getSessionCount() {
  return sessions.size;
}

// Limpieza periódica de sesiones caducadas sin bloquear el proceso.
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(id);
    }
  }
}, 15 * 60 * 1000);

if (typeof cleanupTimer.unref === "function") {
  cleanupTimer.unref();
}

module.exports = {
  ensureSession,
  requireCsrf,
  getSession,
  getSessionCount,
  parseCookies,
  SESSION_COOKIE,
  CSRF_COOKIE,
};
