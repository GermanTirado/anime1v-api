const { ApiError } = require("../utils/api-error");

const usageByDayAndKey = new Map();

function getUtcDayStamp(date) {
  return date.toISOString().slice(0, 10);
}

function getNextUtcMidnightEpochSeconds(now) {
  const resetDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return Math.floor(resetDate.getTime() / 1000);
}

function cleanupOldEntries(currentDayStamp) {
  if (usageByDayAndKey.size < 2000) {
    return;
  }

  for (const key of usageByDayAndKey.keys()) {
    if (!key.endsWith(`:${currentDayStamp}`)) {
      usageByDayAndKey.delete(key);
    }
  }
}

function createDailyRateLimit({
  limitEnv = "DAILY_REQUEST_LIMIT",
  defaultLimit = 100,
  statusCode = 403,
  keyResolver,
}) {
  return function dailyRateLimit(req, res, next) {
    if (String(process.env.DISABLE_RATE_LIMIT).toLowerCase() === "true") {
      return next();
    }

    const now = new Date();
    const dayStamp = getUtcDayStamp(now);
    const limit = Number(process.env[limitEnv] || defaultLimit);
    const resolvedKeys = keyResolver(req);
    const keys = (Array.isArray(resolvedKeys) ? resolvedKeys : [resolvedKeys]).filter(Boolean);
    const usageKeys = keys.map((key) => `${key}:${dayStamp}`);

    cleanupOldEntries(dayStamp);

    const currentUsage = Math.max(
      0,
      ...usageKeys.map((key) => usageByDayAndKey.get(key) || 0)
    );
    const resetAt = getNextUtcMidnightEpochSeconds(now);

    res.setHeader("X-RateLimit-Limit", String(limit));
    res.setHeader("X-RateLimit-Reset", String(resetAt));

    if (currentUsage >= limit) {
      res.setHeader("X-RateLimit-Remaining", "0");
      return next(new ApiError(statusCode, `Limite de requests alcanzado. Tu plan permite ${limit} requests/dia.`));
    }

    const updatedUsage = currentUsage + 1;
    usageKeys.forEach((key) => {
      usageByDayAndKey.set(key, (usageByDayAndKey.get(key) || 0) + 1);
    });
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, limit - updatedUsage)));

    return next();
  };
}

const dailyRateLimit = createDailyRateLimit({
  limitEnv: "DAILY_REQUEST_LIMIT",
  defaultLimit: 100,
  statusCode: 403,
  keyResolver: (req) => req.apiKey || "anonymous",
});

// El BFF agrupa a todos los navegadores: limita por sesión para el uso normal
// y por IP con un cupo mayor para que borrar la cookie no permita abusar.
const bffDailyRateLimit = createDailyRateLimit({
  limitEnv: "BFF_DAILY_REQUEST_LIMIT",
  defaultLimit: 300,
  statusCode: 429,
  keyResolver: (req) => `session:${req.session?.id || "anonymous"}`,
});

const bffIpDailyRateLimit = createDailyRateLimit({
  limitEnv: "BFF_IP_DAILY_REQUEST_LIMIT",
  defaultLimit: 3000,
  statusCode: 429,
  keyResolver: (req) => `ip:${req.ip || "unknown"}`,
});

module.exports = {
  dailyRateLimit,
  bffDailyRateLimit,
  bffIpDailyRateLimit,
  createDailyRateLimit,
};
