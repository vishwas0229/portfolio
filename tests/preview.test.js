const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createPreview } = require("../scripts/portfolio-preview.cjs");
const app = require("../server/local-server");

const hostname = "profile-demo.trycloudflare.com";
const domain = "second-preview.ngrok.app";
const servers = [];
let preview, reserved;
async function listen(server) {
  servers.push(server);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return server.address().port;
}
function request(port, path, { host = hostname, method = "GET", headers = {}, body = "" } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1", port, path, method, headers: {host, ...headers}
    }, response => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { text += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, text }));
      response.on("error", reject);
    });
    req.on("error", reject);
    req.end(body);
  });
}
before(async () => {
  const port = await listen(app);
  preview = await listen(createPreview(port));
  reserved = await listen(createPreview(port, domain));
});
after(async () => {
  for (const server of servers.reverse()) {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  }
});

test("preview uses the public address and serves the required portfolio assets", async () => {
  const home = await request(preview, "/");
  assert.equal(home.status, 200);
  assert.ok(home.text.includes('href="https://' + hostname + '/"'));
  assert.doesNotMatch(home.text, /localhost:8888|href="\/admin\//);
  for (const path of [
    "/assets/css/main.css", "/assets/js/profile.js?v=2", "/assets/js/app.js", "/assets/js/desk.mjs",
    "/assets/images/profile.jpg", "/vendor/inter.woff2", "/vendor/qrcode.js", "/vendor/three.min.js"
  ]) assert.equal((await request(preview, path, { method:"HEAD" })).status, 200, path);
  assert.match((await request(app.address().port, "/", {host:"127.0.0.1:" + app.address().port})).text, /href="\/admin\//);
});

test("preview omits private files, dashboard and admin actions", async () => {
  for (const path of ["/.env", "/admin", "/admin/", "/admin/admin.js", "/api/admin/session",
    "/api/admin/messages", "/scripts/portfolio-preview.cjs", "/docs/mysql.sql"]) {
    assert.equal((await request(preview, path)).status, 404, path);
  }
  for (const method of ["PUT","PATCH","DELETE"]) {
    assert.equal((await request(preview, "/api/profile", {method})).status, 405);
  }
  assert.equal((await request(preview, "/api/projects", {method:"POST"})).status, 405);
});

test("preview passes same-origin feedback to validation without saving invalid input", async () => {
  const options = {method:"POST", headers:{"content-type":"application/json", origin:"https://" + hostname}, body:"{}"};
  assert.equal((await request(preview, "/api/contact", options)).status, 422);
  options.headers.origin = "https://unrelated.example";
  assert.equal((await request(preview, "/api/contact", options)).status, 403);
  assert.equal((await request(preview, "/api/analytics", options)).status, 403);
});

test("Cloudflare and reserved ngrok previews accept only their configured hosts", async () => {
  assert.equal((await request(preview, "/", {host:domain})).status, 403);
  assert.equal((await request(reserved, "/")).status, 403);
  assert.equal((await request(reserved, "/", {host:domain})).status, 200);
  assert.throws(() => createPreview(8888, "https://not-a-host.example/"), /hostname/);
});

test("preview drops private headers, cookies and admin query options", async () => {
  let observed;
  const fixture = http.createServer((req, res) => {
    observed = req;
    res.setHeader("set-cookie", "session=ignored");
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({data:[{demo_url:"http://localhost:8888/"}]}));
  });
  const client = await listen(createPreview(await listen(fixture)));
  const response = await request(client, "/api/projects?admin=1", {
    headers:{cookie:"session=fixture", authorization:"Bearer fixture"}
  });
  assert.equal(observed.url, "/api/projects");
  assert.equal(observed.headers.cookie, undefined);
  assert.equal(observed.headers.authorization, undefined);
  assert.equal(response.headers["set-cookie"], undefined);
  assert.equal(JSON.parse(response.text).data[0].demo_url, "https://" + hostname + "/");
});
