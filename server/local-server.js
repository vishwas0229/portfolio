const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = path.resolve(__dirname, "../_public");
const HANDLERS = path.resolve(__dirname, "./handlers");
const { config } = require("./handlers/_shared/config");
const PORT = config.port;
const HOST = "127.0.0.1";
const MAX_BODY = 64 * 1024;

const ROUTES = {
  health: "health",
  github: "github",
  leetcode: "leetcode",
  contact: "contact",
  analytics: "analytics",
  profile: "profile",
  projects: "projects",
  certificates: "certificates",
  "admin/login": "admin-login",
  "admin/logout": "admin-logout",
  "admin/session": "admin-session",
  "admin/account": "admin-account",
  "admin/messages": "admin-messages",
  "admin/analytics": "admin-analytics"
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

function route(pathname) {
  const prefix = pathname.startsWith("/api/") ? "/api/" : null;
  if (!prefix) return null;
  const value = pathname.slice(prefix.length).replace(/^\/+|\/+$/g, "");
  if (Object.hasOwn(ROUTES, value)) return { fn: ROUTES[value] };
  for (const name of ["projects", "certificates", "admin/messages"]) {
    if (value.startsWith(name + "/") && !value.slice(name.length + 1).includes("/")) {
      return { fn: ROUTES[name] };
    }
  }
  return null;
}

async function readBody(req, limit = MAX_BODY) {
  return await new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", chunk => {
      if (size > limit) return;
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function setResponse(res, result) {
  const headers = { ...(result.headers || {}) };
  const cookies = result.multiValueHeaders?.["set-cookie"] || headers["set-cookie"];
  delete headers["set-cookie"];

  if (Array.isArray(cookies) && cookies.length) {
    res.setHeader("Set-Cookie", cookies);
  }

  res.writeHead(result.statusCode || 200, headers);
  res.end(result.body || "");
}

async function handleFunction(req, res, url, match) {
  const mod = require(path.join(HANDLERS, match.fn + ".js"));
  const body = ["GET","HEAD"].includes(req.method || "GET") ? "" : await readBody(req, match.fn === "profile" ? 384 * 1024 : MAX_BODY);

  const event = {
    httpMethod: req.method || "GET",
    path: url.pathname,
    clientIp: req.socket.remoteAddress,
    headers: Object.fromEntries(Object.entries(req.headers).map(([key, value]) => [key.toLowerCase(), Array.isArray(value) ? value.join(",") : String(value || "")])),
    queryStringParameters: Object.fromEntries(url.searchParams.entries()),
    body,
    isBase64Encoded: false
  };

  const result = await mod.handler(event, {});
  setResponse(res, result);
}

// Only the browser assets listed here may be served from installed packages.
const CLIENT_ASSETS = new Map([
  ["/vendor/qrcode.js", "qrcode-generator/dist/qrcode.js"],
  ["/vendor/three.min.js", "three/build/three.min.js"],
  ["/vendor/inter.woff2", "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"],
  ["/vendor/css/all.min.css", "@fortawesome/fontawesome-free/css/all.min.css"],
  ...["brands-400", "solid-900", "regular-400"].map(face => [
    `/vendor/webfonts/fa-${face}.woff2`, `@fortawesome/fontawesome-free/webfonts/fa-${face}.woff2`
  ])
]);

function staticFilePath(pathname) {
  if (CLIENT_ASSETS.has(pathname)) {
    const asset = path.resolve(__dirname, "../node_modules", CLIENT_ASSETS.get(pathname));
    return fs.existsSync(asset) ? asset : null;
  }
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (_) { return null; }
  const clean = decoded === "/" ? "/index.html" : decoded;
  const target = path.resolve(ROOT, "." + clean);
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return null;

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    const index = path.join(target, "index.html");
    return fs.existsSync(index) ? index : null;
  }
  return fs.existsSync(target) && fs.statSync(target).isFile() ? target : null;
}

async function handleStatic(req, res, url) {
  const target = staticFilePath(url.pathname);
  if (!target) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const isHtml = target.endsWith(".html");
  const headers = {
    "content-type": MIME[path.extname(target).toLowerCase()] || "application/octet-stream",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "cache-control": isHtml ? "no-store, no-cache, must-revalidate" : "public, max-age=3600"
  };

  const stream = fs.createReadStream(target);
  stream.on("error", () => {
    res.destroy();
  });

  res.writeHead(200, headers);
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const host = (req.headers.host || "").toLowerCase();
    const port = req.socket.localPort;
    const allowed = ["localhost", "127.0.0.1"].some(name =>
      host === name + ":" + port || (port === 80 && host === name));
    const origin = req.headers.origin;
    if (!allowed || (origin && origin !== new URL("http://" + host).origin)) {
      res.writeHead(403);
      res.end("Local requests only");
      return;
    }
    if (!req.url.startsWith("/") || req.url.startsWith("//")) {
      res.writeHead(400);
      res.end("Invalid request path");
      return;
    }
    const url = new URL(req.url, "http://" + host);
    if (url.pathname === "/admin") {
      res.writeHead(302, { location: "/admin/" });
      res.end();
      return;
    }
    const apiRoute = route(url.pathname);

    if (apiRoute) {
      await handleFunction(req, res, url, apiRoute);
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: "Unknown endpoint." }));
      return;
    }
    await handleStatic(req, res, url);
  } catch (error) {
    const statusCode = error?.statusCode || 500;
    console.error("[local-server] request failed", {
      method: req.method,
      path: req.url,
      statusCode,
      code: error?.code,
      message: error?.message
    });
    if (!res.headersSent) {
      res.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
    }
    res.end(JSON.stringify({
      ok: false,
      error: statusCode === 413 ? "Payload too large." : "Local server error."
    }));
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log("Rahul Portfolio running at http://localhost:" + PORT);
  });
}
module.exports = server;
