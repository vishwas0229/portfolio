const { json, options } = require("./_shared/http");
const { readJsonBody, validateAdminEmail } = require("./_shared/validation");
const { checkRateLimit, getClientIp, rateLimitHeaders, resetRateLimit } = require("./_shared/rate-limit");
const { verifyPassword, createLoginSession, requireSameOrigin, SESSION_TTL_SECONDS } = require("./_shared/auth");
const { list } = require("./_shared/db");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return options(event);
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "Method not allowed" }, event, { allow: "POST, OPTIONS" });

  const rateKey = "admin-login:" + getClientIp(event);
  const limited = checkRateLimit(rateKey, 5, 15 * 60 * 1000);
  if (!limited.allowed) {
    return json(429, {
      ok: false,
      error: "Too many login attempts. Try again later.",
      retryAfter: limited.retryAfter
    }, event, rateLimitHeaders(limited, 5));
  }

  try {
    requireSameOrigin(event);
    const payload = readJsonBody(event, 8192);
    const email = validateAdminEmail(payload.email, 160);
    const password = typeof payload.password === "string" ? payload.password : "";

    if (!email.ok || password.length < 1) {
      return json(401, { ok: false, error: "Invalid email or password." }, event, rateLimitHeaders(limited, 5));
    }

    const rows = await list(
      "admins",
      `?select=email,role,password_hash,active,session_version&email=eq.${encodeURIComponent(email.value)}&limit=1`
    );
    const admin = Array.isArray(rows) ? rows[0] : null;
    const valid = Boolean(admin) &&
      Boolean(admin.active) &&
      admin.role === "admin" &&
      verifyPassword(password, admin.password_hash);

    if (!valid) {
      return json(401, { ok: false, error: "Invalid email or password." }, event, rateLimitHeaders(limited, 5));
    }

    resetRateLimit(rateKey);
    const authSession = createLoginSession(admin.email, admin.session_version, event);

    return json(200, {
      ok: true,
      authenticated: true,
      user: { email: admin.email, role: admin.role },
      csrfToken: authSession.csrf,
      expiresIn: SESSION_TTL_SECONDS
    }, event, {
      "set-cookie": authSession.cookies,
      "cache-control": "no-store"
    });
  } catch (error) {
    console.error("[admin-login] request failed", {
      code: error?.code || null,
      message: error?.message || String(error),
      statusCode: error?.statusCode || null
    });

    const dbErrorCodes = new Set([
      "DB_NOT_CONFIGURED",
      "DB_CONFIG_INVALID",
      "DB_KEY_INVALID",
      "PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "ENOTFOUND",
      "ER_ACCESS_DENIED_ERROR",
      "PROTOCOL_CONNECTION_LOST",
      "ECONNRESET"
    ]);
    const status = error?.statusCode || (dbErrorCodes.has(error?.code) ? 503 : 500);
    const errorMessage = dbErrorCodes.has(error?.code)
      ? "Admin database connection failed. Check DATABASE_URL, the server key path and your local MySQL service."
      : status === 403
        ? "Request is not authorized."
        : status === 503
          ? "Admin authentication service is not configured."
          : "Login request could not be processed.";

    return json(status, { ok: false, error: errorMessage }, event);
  }
};
