"use strict";
// Opt-in preview only. The local server and its administrator routes stay on loopback.
const http = require("node:http");
const { spawn } = require("node:child_process");
const { config } = require("../server/handlers/_shared/config");
const local = "127.0.0.1";

function reply(res, code, message) {
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(code, {"content-type":"text/plain; charset=utf-8", "cache-control":"no-store"});
  res.end(message);
}

// Only published routes are available from the portfolio. No admin endpoints, private
// files, editor saves, incoming cookies, authorization headers or admin query options.
const files = new Set([
  "/", "/index.html", "/favicon.ico", "/site.webmanifest", "/og-image.jpg",
  "/assets/css/main.css", "/assets/js/app.js", "/assets/js/desk.mjs",
  "/assets/js/profile.js", "/assets/profile.json", "/vendor/qrcode.js", "/robots.txt",
  "/vendor/three.min.js", "/vendor/inter.woff2", "/vendor/css/all.min.css",
  "/vendor/webfonts/fa-brands-400.woff2", "/vendor/webfonts/fa-solid-900.woff2",
  "/vendor/webfonts/fa-regular-400.woff2"
]);
const reads = new Set(["/api/projects","/api/certificates","/api/profile","/api/github","/api/leetcode"]);
const submissions = new Set(["/api/contact","/api/analytics"]);
function rewrite(path, text, base) {
  if (path === "/" || path === "/index.html") {
    return text.replaceAll('href="/admin/"', 'href="/"')
      .replaceAll('aria-label="Rahul, open admin console"', 'aria-label="Portfolio home"')
      .replaceAll('aria-label="Open admin console"', 'aria-label="Portfolio home"')
      .replace(/http:\/\/localhost:8888\/?/g, base + "/");
  }
  if (path === "/api/projects") {
    const result = JSON.parse(text);
    if (Array.isArray(result.data)) {
      for (const item of result.data) {
        if (/^http:\/\/(localhost|127\.0\.0\.1):8888\/?$/.test(item.demo_url)) item.demo_url = base + "/";
      }
    }
    return JSON.stringify(result);
  }
  return text;
}

async function forwardPortfolio(req, res, path, origin, upstream) {
  let target = path;
  const headers = {};
  let body;
  if (submissions.has(path)) {
    if (req.method !== "POST" || req.headers.origin !== origin ||
        req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return reply(res, 403, "Use the portfolio form.");
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      bytes += chunk.length;
      if (bytes > 16384) return reply(res, 413, "Message too large.");
      chunks.push(chunk);
    }
    body = Buffer.concat(chunks);
    headers["content-type"] = "application/json";
    headers.origin = upstream;
  } else {
    if (req.method !== "GET" && req.method !== "HEAD") return reply(res, 405, "Read-only route.");
    if (!files.has(path) && !reads.has(path) && !/^\/assets\/images\/[\w-]+\.(png|jpe?g|webp)$/i.test(path)) {
      return reply(res, 404, "No public portfolio route here.");
    }
    if (path === "/api/github" || path === "/api/leetcode") {
      const name = new URL(req.url, origin).searchParams.get("username");
      if (name && /^[a-z0-9_-]{1,40}$/i.test(name)) target += "?username=" + encodeURIComponent(name);
    }
  }
  const response = await fetch(upstream + target, {
    method: req.method, headers, body, redirect: "error", signal: AbortSignal.timeout(45000)
  });
  const type = response.headers.get("content-type") || "application/octet-stream";
  const out = {
    "content-type":type, "cache-control":"no-store", "x-content-type-options":"nosniff",
    "x-frame-options":"DENY", "referrer-policy":"no-referrer", "x-robots-tag":"noindex, nofollow"
  };
  if (req.method === "HEAD" || response.status === 204) {
    res.writeHead(response.status, out);
    return res.end();
  }
  const transform = response.ok && ["/", "/index.html", "/api/projects"].includes(path);
  const payload = transform ? rewrite(path, await response.text(), origin)
    : Buffer.from(await response.arrayBuffer());
  res.writeHead(response.status, out);
  res.end(payload);
}

function createPreview(port, domain = "") {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid local port.");
  if (domain && !/^[a-z0-9-]+\.ngrok\.(dev|app|io)$/.test(domain)) {
    throw Error("Use just your reserved ngrok hostname, without https:// or a path.");
  }
  const upstream = "http://" + local + ":" + port;
  return http.createServer((req, res) => {
    const host = (req.headers.host || "").toLowerCase();
    const current = req.socket.localPort;
    const loopback = host === "localhost:" + current || host === local + ":" + current;
    const validDomain = domain ? domain === host : /^[a-z0-9-]+\.trycloudflare\.com$/.test(host);
    if (!loopback && !validDomain) return reply(res, 403, "Unexpected preview host.");
    const path = req.url.split("?")[0];
    const origin = (loopback ? "http://" : "https://") + host;
    forwardPortfolio(req, res, path, origin, upstream)
      .catch(() => reply(res, 502, "Check your local portfolio server."));
  });
}

async function start(domain) {
  const server = createPreview(config.port, domain);
  const upstream = "http://" + local + ":" + config.port;
  try {
    const health = await fetch(upstream + "/api/health", { signal: AbortSignal.timeout(5000), redirect: "error" });
    if (!health.ok || (await health.json()).service !== "rahul-portfolio-api") throw Error();
  } catch {
    throw Error("Start the portfolio with npm start on port " + config.port + " first, then run npm run preview.");
  }
  server.listen(0, local, () => {
    const address = "http://" + local + ":" + server.address().port;
    const program = domain ? "ngrok" : "cloudflared";
    const args = domain ? ["http", address, "--url", "https://" + domain]
      : ["tunnel", "--url", address];
    console.log("Local preview", address);
    console.log("The public URL will appear below. Keep this window open. Ctrl+C stops the preview.");
    // The tunnel only needs the preview address and its own system configuration.
    const env = Object.fromEntries(Object.entries(process.env)
      .filter(([key]) => !/^(DATABASE_URL$|DB_|ADMIN_|MYSQL_|COOKIE_)/i.test(key)));
    const child = spawn(program, args, { stdio: "inherit", shell: false, env });
    const stop = () => {
      if (child.pid && child.exitCode === null && !child.killed) child.kill();
      server.close();
      server.closeAllConnections();
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    child.once("error", error => {
      console.error("Could not start", program, error.code);
      if (!domain) console.error("Use winget install -e --id Cloudflare.cloudflared and open a fresh CMD.");
      process.exitCode = 1;
      stop();
    });
    child.once("exit", code => {
      if (code) process.exitCode = code;
      server.close();
      server.closeAllConnections();
    });
  });
}

if (require.main === module) {
  if (process.argv.length > 3) {
    console.error("Run npm run preview or supply one reserved ngrok hostname after --.");
    process.exitCode = 1;
  } else {
    start((process.argv[2] || "").trim().toLowerCase()).catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}
module.exports = { createPreview };
