// Run against the disposable database initialized in the CI job.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { randomUUID } = require("node:crypto");
const base = "http://127.0.0.1:8888/api/";
const tag = randomUUID();
let cookie, csrf;

async function request(route, method = "GET", data, expected = 200) {
  const headers = { origin: "http://127.0.0.1:8888", "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  if (csrf) headers["x-csrf-token"] = csrf;
  const response = await fetch(base + route, { method, headers, body: JSON.stringify(data) });
  const body = await response.json();
  assert.equal(response.status, expected, method + " " + route + " " + (body.error || ""));
  if (body.csrfToken) csrf = body.csrfToken;
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.map(c => c.split(";")[0]).join("; ");
  return body;
}

test("local MySQL round trips", async t => {
  assert.equal(process.env.GITHUB_ACTIONS, "true", "Use a disposable CI database only");
  const login = { email: "admin@localhost", password: "Admin@12345678" };
  assert.equal((await request("health?deep=1")).database, "up");
  const initial = await request("profile");
  assert.equal(initial.revision, 0);
  await request("profile", "PUT", initial, 401);
  assert.equal((await request("admin/login", "POST", login)).authenticated, true);
  assert.equal((await request("admin/session")).authenticated, true);

  await t.test("only authorized, current profile edits reach the public page", async () => {
    const token = csrf;
    csrf = null;
    await request("profile", "PUT", initial, 403);
    csrf = token;
    const data = { ...initial.data, name: "Test profile", showGame: false };
    await request("profile", "PUT", {data: {...data, instagram:"https://example.com/"}, revision:0}, 422);
    const saved = await request("profile", "PUT", {data, revision:0});
    assert.equal(saved.revision, 1);
    await request("profile", "PUT", initial, 409);
    assert.deepEqual((await request("profile")).data, saved.data);
    const update = await request("profile", "PUT", {data: initial.data, revision:1});
    assert.equal(update.revision, 2);
    await request("profile", "PUT", saved, 409);
    assert.equal((await request("profile")).data.name, initial.data.name);
  });

  await t.test("edit and rename a project without changing its ID", async () => {
    const input = { title: "Local test", slug: tag, summary: "Test project" };
    const { data } = await request("projects", "POST", input, 201);
    await request("projects", "POST", input, 409);
    const path = "projects/" + tag;
    const { data: updated } = await request(path, "PATCH", { slug: tag + "-edit", techStack: ["Node"] });
    assert.equal(updated.id, data.id);
    assert.deepEqual(updated.tech_stack, ["Node"]);
    await request(path, "GET", undefined, 404);
    await request(path + "-edit", "DELETE");
    await request(path + "-edit", "DELETE", undefined, 404);
  });

  await t.test("validate, persist and clear a certificate date", async () => {
    const input = { title: tag, issuedOn: "2026-02-30" };
    await request("certificates", "POST", input, 422);
    input.issuedOn = "2026-02-28";
    const { data } = await request("certificates", "POST", input, 201);
    assert.equal(data.issued_on, input.issuedOn);
    const path = "certificates/" + data.id;
    const { data: updated } = await request(path, "PATCH", { issuedOn: null });
    assert.equal(updated.id, data.id);
    assert.equal(updated.issued_on, null);
    await request(path, "DELETE");
    await request(path, "PATCH", { title: "Missing" }, 404);
  });

  await t.test("keep the same feedback ID across status changes", async () => {
    const message = { name: "Test", email: "ci@example.com", message: tag };
    const { data } = await request("contact", "POST", message, 201);
    for (const status of ["read", "archived", "new"]) {
      const result = await request("admin/messages/" + data.id, "PATCH", { status });
      assert.equal(result.data.id, data.id);
      assert.equal(result.data.status, status);
    }
    await request("admin/messages?limit=invalid", "GET", undefined, 400);
  });

  await t.test("record a visit and retrieve daily totals", async () => {
    await request("analytics", "POST", { event: "visit" }, 202);
    const report = await request("admin/analytics");
    assert.ok(report.totals.visits > 0);
    assert.match(Object.keys(report.byDay)[0], /^\d{4}-\d\d-\d\d$/);
  });

  await t.test("invalid current password keeps the session, logout allows sign-in again", async () => {
    await request("admin/account", "PATCH", { currentPassword: "wrong", newPassword: tag }, 422);
    assert.equal((await request("admin/session")).authenticated, true);
    await request("admin/logout", "POST");
    assert.equal((await request("admin/session")).authenticated, false);
    assert.equal((await request("admin/login", "POST", login)).authenticated, true);
  });

  await t.test("admin passwords require at least eight characters", async () => {
    const currentPassword = login.password;
    const newPassword = tag.slice(0, 8);
    await request("admin/account", "PATCH", { currentPassword, newPassword: newPassword.slice(1) }, 422);
    await request("admin/account", "PATCH", { currentPassword, newPassword });
    await request("admin/logout", "POST");
    const result = await request("admin/login", "POST", { email: login.email, password: newPassword });
    assert.equal(result.authenticated, true);
  });
});
