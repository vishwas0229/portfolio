import { access, readFile } from "node:fs/promises";
import assert from "node:assert/strict";

for (const file of [
  "_public/index.html", "_public/admin/index.html", "_public/assets/js/app.js",
  "_public/assets/profile.json", "_public/assets/js/profile.js", "server/handlers/profile.js", "docs/mysql.sql",
  "docs/mysql-seed.sql", "scripts/setup-local-db.js", "scripts/portfolio-preview.cjs", ".env.example",
  "_public/assets/images/desk.webp", "_public/assets/images/globe.png", "_public/assets/images/profile.jpg",
  "_public/assets/css/main.css", "_public/admin/admin.css", "_public/og-image.jpg", "_public/favicon.ico", "_public/robots.txt", "server/local-server.js",
  "server/handlers/health.js", "server/handlers/github.js", "server/handlers/leetcode.js"
]) await access(file);

const html = await readFile("_public/index.html", "utf8");
assert.match(html, /name="robots" content="noindex, nofollow"/);
assert.match(html, /rel="canonical" href="http:\/\/localhost:8888"/);
const admin = await readFile("_public/admin/index.html", "utf8");
const script = (await readFile("_public/admin/admin.js", "utf8")) + (await readFile("_public/admin/profile-editor.js", "utf8"));
for (const [, id] of script.matchAll(/\$\("([\w-]+)"\)/g)) {
  assert.ok(admin.includes('id="' + id + '"'), "Missing admin element " + id);
}

for (const markup of [html, admin]) {
  const ids = [...markup.matchAll(/\bid="([\w-]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, "Duplicate element ID");
  for (const [, id] of markup.matchAll(/(?:aria-controls|aria-labelledby|for)="([\w-]+)"/g)) {
    assert.ok(ids.includes(id), "Missing control or label " + id);
  }
}
const app = await readFile("_public/assets/js/app.js", "utf8");
const desk = await readFile("_public/assets/js/desk.mjs", "utf8");
for (const [, id] of (app + desk).matchAll(/(?:getElementById|byId|setGitHubText|setLeetCodeText)\("([\w-]+)"/g)) {
  assert.ok(html.includes('id="' + id + '"'), "Missing portfolio element " + id);
}
assert.doesNotMatch(html, /<(script|link)\b[^>]*(?:src|href)="https:\/\//i);
assert.doesNotMatch(html, /<script[^>]+(?:desk\.mjs|three\.min\.js)/);
JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
JSON.parse(await readFile("_public/site.webmanifest", "utf8"));
console.log("Local site validation passed.");
