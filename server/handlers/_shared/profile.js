const defaults = require("../../../_public/assets/profile.json");
const { config } = require("./config");
const { validateEmail } = require("./validation");

const fields = {
  name: 54, role: 60, location: 80, intro: 420, summary: 1500, degree: 80, headline: 90,
  phone: 40, email: 160, emailLabel: 160, github: 39, linkedin: 250, instagram: 250, x: 250,
  leetcode: 40, about: 3000, objective: 2000, tools: 600, preference: 1200, interests: 1200,
  declaration: 1200, highlights: 2400, finalTitle: 100, finalNote: 1000, contactIntro: 250,
  greeting: 450, photo: 280000, cover: 500
};
const groups = {
  skills: { name: 90, level: 40 },
  education: { title: 160, period: 60, description: 600 },
  extra: { title: 80, description: 2000 }
};
const platforms = {
  linkedin: ["linkedin.com"], instagram: ["instagram.com"], x: ["x.com", "twitter.com"]
};
const required = new Set(["name", "role", "intro", "github", "leetcode"]);

function initialProfile() {
  return { ...defaults, github: config.githubUsername, leetcode: config.leetcodeUsername };
}

function invalid(message) {
  throw Object.assign(new Error(message), { statusCode: 422 });
}
function text(value, field, max, mandatory = false) {
  if (typeof value !== "string" || (mandatory && !value.trim()) || value.trim().length > max) {
    invalid(`Check ${field} (maximum ${max} characters).`);
  }
  return value.trim();
}

function checkedUrl(value, field) {
  if (!value) return "";
  if (field === "photo" && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  const social = platforms[field];
  if (!social && /^\/assets\/images\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(value)) return value;
  let url;
  try { url = new URL(value); } catch { invalid(`Invalid ${field} URL.`); }
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      (social && (!social.includes(url.hostname.replace(/^www\./, "")) || url.pathname === "/"))) {
    invalid(`Enter the HTTPS ${field} link.`);
  }
  if (url.href.length > fields[field]) invalid(`The ${field} URL is too long.`);
  return url.href;
}

// Only public content is writable. Never accept raw markup, settings or credentials.
function validateProfile(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) invalid("Profile data is required.");
  const out = {};
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(defaults, key)) invalid("Unexpected profile field.");
  }
  for (const [key, max] of Object.entries(fields)) {
    out[key] = text(input[key], key, max, required.has(key));
  }
  for (const key of ["linkedin", "instagram", "x", "photo", "cover"]) {
    out[key] = checkedUrl(out[key], key);
  }
  if (out.email && !validateEmail(out.email, 160).ok) invalid("Enter a valid contact email.");
  if (!/^[a-z0-9-]{1,39}$/i.test(out.github)) invalid("Enter a GitHub username.");
  if (!/^[a-z0-9_-]{1,40}$/i.test(out.leetcode)) invalid("Enter a LeetCode username.");
  for (const [key, shape] of Object.entries(groups)) {
    const rows = input[key];
    if (!Array.isArray(rows) || rows.length > 30) invalid(`Use up to 30 entries in ${key}.`);
    out[key] = rows.map(row => {
      const item = {};
      for (const [field, max] of Object.entries(shape)) {
        item[field] = text(row?.[field], key + " " + field, max, ["title", "name"].includes(field));
      }
      if (key === "skills") {
        if (!Number.isInteger(row.percent) || row.percent < 0 || row.percent > 100) invalid("Skill levels must be 0–100.");
        item.percent = row.percent;
      }
      return item;
    });
  }
  for (const key of Object.keys(defaults).filter(k => typeof defaults[k] === "boolean")) {
    if (typeof input[key] !== "boolean") invalid("Invalid visibility setting.");
    out[key] = input[key];
  }
  return out;
}

module.exports = { initialProfile, validateProfile };
