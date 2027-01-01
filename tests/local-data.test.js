const test = require("node:test");
const assert = require("node:assert/strict");
const { parseQuery } = require("../server/handlers/_shared/db");

test("MySQL queries bind filters and preserve ordering and limits", () => {
  const query = parseQuery("projects", "?select=id,title&published=eq.true&display_order=gte.2&order=display_order.asc&limit=10");
  assert.equal(query.selectSql, "id, title");
  assert.equal(query.whereSql, " WHERE published = ? AND display_order >= ?");
  assert.deepEqual(query.values, [1, "2"]);
  assert.equal(query.orderSql, " ORDER BY display_order ASC");
  assert.equal(query.limitSql, " LIMIT 10");
});

test("MySQL queries reject unknown tables and fields", () => {
  assert.throws(() => parseQuery("secrets"), /Unsupported database table/);
  assert.throws(() => parseQuery("projects", "?unknown=eq.value"), /Unsupported query filter/);
});

test("fresh MySQL seed supports the documented local login", () => {
  const { verifyPassword } = require("../server/handlers/_shared/auth");
  const sql = require("node:fs").readFileSync("docs/mysql-seed.sql", "utf8");
  const hash = sql.match(/'admin@localhost','([^']+)'/)[1];
  assert.ok(verifyPassword("Admin@12345678", hash));
});

test("the admin form and hash generator use the eight-character minimum", () => {
  const { spawnSync } = require("node:child_process");
  const { verifyPassword } = require("../server/handlers/_shared/auth");
  const html = require("node:fs").readFileSync("_public/admin/index.html", "utf8");
  assert.match(html, /id="newPassword"[^>]*minlength="8"/);
  const generate = password => spawnSync(process.execPath,
    ["scripts/generate-password-hash.mjs", password], { encoding: "utf8" });
  const short = generate("1234567");
  assert.equal(short.status, 1);
  assert.match(short.stderr, /at least 8 characters/);
  const valid = generate("12345678");
  assert.equal(valid.status, 0);
  assert.ok(verifyPassword("12345678", valid.stdout.trim()));
});
