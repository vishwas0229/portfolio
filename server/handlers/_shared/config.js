const intEnv = (name, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  const value = Number.parseInt(process.env[name] || "", 10);
  return Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback;
};

const trimEnv = (name, fallback) => {
  const value = String(process.env[name] || "").trim();
  return value || fallback;
};

const port = intEnv("PORT", 8888, 1, 65535);
const compose = process.argv.includes("--local-compose") && require("node:fs").existsSync("/.dockerenv");
const config = Object.freeze({
  port,
  compose,
  githubUsername: trimEnv("GITHUB_USERNAME", "vishwas0229"),
  leetcodeUsername: trimEnv("LEETCODE_USERNAME", "vishwas0229"),
  githubCacheTtlMs: intEnv("GITHUB_CACHE_TTL_SECONDS", 300, 15, 86400) * 1000,
  leetcodeCacheTtlMs: intEnv("LEETCODE_CACHE_TTL_SECONDS", 300, 15, 86400) * 1000,
  cacheStaleMs: intEnv("API_CACHE_STALE_SECONDS", 3600, 60, 604800) * 1000,
  apiRateLimitWindowMs: intEnv("API_RATE_LIMIT_WINDOW_SECONDS", 60, 10, 3600) * 1000,
  apiRateLimitMax: intEnv("API_RATE_LIMIT_MAX", 60, 1, 600),
  appVersion: trimEnv("APP_VERSION", "local"),
  secureCookies: String(process.env.COOKIE_SECURE || "false").toLowerCase() !== "false",
  adminSessionTtlSeconds: intEnv("ADMIN_SESSION_TTL_SECONDS", 1800, 300, 86400)
});

module.exports = { config };
