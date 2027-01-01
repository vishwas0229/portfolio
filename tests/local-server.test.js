const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const server = require("../server/local-server");
const { getDatabaseUrl, update, remove } = require("../server/handlers/_shared/db");
let base;

before(async () => {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => new Promise(resolve => server.close(resolve)));

test("portfolio and dashboard load on loopback", async () => {
  assert.match(await (await fetch(base)).text(), /Rahul \| Portfolio/);
  const admin = await fetch(base + "/admin");
  assert.equal(admin.url, base + "/admin/");
  assert.match(await admin.text(), /id="loginForm"/);
  const manifest = await fetch(base + "/site.webmanifest");
  assert.match(manifest.headers.get("content-type"), /^application\/manifest\+json/);
  assert.equal((await (await fetch(base + "/api/health")).json()).ok, true);
});

test("server files stay private and extra path components return 404", async () => {
  for (const path of ["/.env", "/docs/mysql.sql", "/server/local-server.js", "/api/health/missing", "/api/projects/a/b"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});

test("API accepts the local origin and refuses unrelated origins", async () => {
  for (const [origin, status] of [[base, 200], ["https://example.org", 403]]) {
    const result = await fetch(base + "/api/health", { headers: { origin } });
    assert.equal(result.status, status);
  }
});

test("malformed cookies leave the session anonymous", async () => {
  const result = await fetch(base + "/api/admin/session", { headers: { cookie: "old=%XX" } });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).authenticated, false);
});

test("input errors return JSON with a client error status", async () => {
  for (const [route, body, status] of [
    ["contact", "{", 400], ["analytics", "null", 400],
    ["analytics", "a".repeat(5000), 413], ["contact", "a".repeat(70000), 413],
    ["contact", "{}", 422]
  ]) {
    const result = await fetch(base + "/api/" + route, {
      method: "POST", headers: { "content-type": "application/json" }, body
    });
    assert.equal(result.status, status);
    assert.equal((await result.json()).ok, false);
  }
});

test("database configuration stays local", () => {
  const saved = process.env.DATABASE_URL;
  try {
    process.env.DATABASE_URL = "mysql://127.0.0.1:3306/portfolio";
    assert.equal(getDatabaseUrl().hostname, "127.0.0.1");
    process.env.DATABASE_URL = "mysql://example.org/portfolio";
    assert.throws(getDatabaseUrl, { code: "DB_CONFIG_INVALID" });
  } finally {
    if (saved === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = saved;
  }
});

test("mutations require a record filter", async () => {
  await assert.rejects(update("projects", "", { title: "Test" }), /Missing update filter/);
  await assert.rejects(remove("certificates", ""), /Missing delete filter/);
});

test("the desk, preview, type and icons are available locally without exposing node_modules", async () => {
  const assets = {
    "/assets/js/desk.mjs":"text/javascript", "/assets/images/globe.png":"image/png",
    "/assets/images/desk.webp":"image/webp", "/vendor/three.min.js":"text/javascript",
    "/vendor/css/all.min.css":"text/css", "/vendor/inter.woff2":"font/woff2",
    "/vendor/webfonts/fa-regular-400.woff2":"font/woff2",
    "/vendor/webfonts/fa-brands-400.woff2":"font/woff2",
    "/vendor/webfonts/fa-solid-900.woff2":"font/woff2"
  };
  for (const [pathname, type] of Object.entries(assets)) {
    const response = await fetch(base + pathname);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
    assert.equal(response.status, 200, pathname);
    assert.equal(response.headers.get("content-type").split(";")[0], type, pathname);
  }
  for (const path of ["/vendor/three/package.json", "/node_modules/three/build/three.min.js", "/vendor/mysql2/index.js"]) {
    assert.equal((await fetch(base + path)).status, 404);
  }
});
