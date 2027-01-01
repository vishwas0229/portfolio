import { access, readFile } from "node:fs/promises";
import assert from "node:assert/strict";

for (const file of [
  "_public/index.html", "_public/admin/index.html", "_public/assets/js/app.js",
  "_public/assets/images/profile.jpg", "_public/robots.txt", "server/local-server.js",
  "server/handlers/health.js", "server/handlers/github.js", "server/handlers/leetcode.js"
]) await access(file);

const html = await readFile("_public/index.html", "utf8");
assert.match(html, /name="robots" content="noindex, nofollow"/);
assert.match(html, /rel="canonical" href="http:\/\/localhost:8888"/);
const admin = await readFile("_public/admin/index.html", "utf8");
const script = await readFile("_public/admin/admin.js", "utf8");
for (const [, id] of script.matchAll(/\$\("([\w-]+)"\)/g)) {
  assert.ok(admin.includes('id="' + id + '"'), "Missing admin element " + id);
}
console.log("Local site validation passed.");
