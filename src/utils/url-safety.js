const dns = require("node:dns").promises;
const net = require("node:net");
const { ApiError } = require("./api-error");

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "local",
  "internal",
]);

function getAllowlist() {
  const raw = process.env.IMAGE_ALLOWED_HOSTS || "";
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function isPrivateIpv4(address) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [a, b] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function normalizeHostname(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[/, "")
    .replace(/\]$/, "");
}

function ipv4FromMappedIpv6(normalized) {
  const rest = normalized.slice("::ffff:".length);

  if (rest.includes(".")) {
    return rest;
  }

  const groups = rest.split(":");
  if (groups.length !== 2) {
    return null;
  }

  const high = Number.parseInt(groups[0], 16);
  const low = Number.parseInt(groups[1], 16);

  if (!Number.isInteger(high) || !Number.isInteger(low)) {
    return null;
  }

  return `${(high >> 8) & 255}.${high & 255}.${(low >> 8) & 255}.${low & 255}`;
}

function isPrivateIpv6(address) {
  const normalized = address.toLowerCase();

  if (normalized.startsWith("::ffff:")) {
    const mapped = ipv4FromMappedIpv6(normalized);
    return mapped ? isPrivateIpv4(mapped) : false;
  }

  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith("ff")
  );
}

function isPrivateAddress(address) {
  const family = net.isIP(address);

  if (family === 4) return isPrivateIpv4(address);
  if (family === 6) return isPrivateIpv6(address);

  return false;
}

function assertSafeUrlShape(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new ApiError(400, "Se requiere una URL remota valida");
  }

  let parsed;

  try {
    parsed = new URL(rawUrl);
  } catch (_error) {
    throw new ApiError(400, "La URL remota no es valida");
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new ApiError(400, "Solo se permiten URLs http o https");
  }

  if (parsed.username || parsed.password) {
    throw new ApiError(400, "La URL remota no puede incluir credenciales");
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) {
    throw new ApiError(400, "La URL remota no tiene host");
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".home.arpa")
  ) {
    throw new ApiError(400, "El host remoto no esta permitido");
  }

  if (net.isIP(hostname) && isPrivateAddress(hostname)) {
    throw new ApiError(400, "El host remoto no esta permitido");
  }

  const allowlist = getAllowlist();
  if (allowlist.length > 0) {
    const allowed = allowlist.some(
      (entry) => hostname === entry || hostname.endsWith(`.${entry}`)
    );

    if (!allowed) {
      throw new ApiError(400, "El host remoto no esta en la lista permitida");
    }
  }

  return parsed;
}

/**
 * Valida protocolo, credenciales, host y resolución DNS para evitar que el
 * proxy de imágenes se use contra la red interna (SSRF).
 */
async function assertSafeRemoteUrl(rawUrl) {
  const parsed = assertSafeUrlShape(rawUrl);
  const hostname = normalizeHostname(parsed.hostname);

  if (net.isIP(hostname)) {
    return parsed;
  }

  let addresses = [];

  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch (_error) {
    throw new ApiError(502, "No se pudo resolver el host remoto");
  }

  if (addresses.length === 0 || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new ApiError(400, "El host remoto resuelve a una direccion no permitida");
  }

  return parsed;
}

module.exports = { assertSafeRemoteUrl, assertSafeUrlShape };
