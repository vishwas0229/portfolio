import crypto from "node:crypto";
import { MIN_ADMIN_PASSWORD_LENGTH } from "../server/handlers/_shared/validation.js";

const password = process.argv[2];
if (!password || password.trim().length < MIN_ADMIN_PASSWORD_LENGTH) {
  console.error("Usage: node scripts/generate-password-hash.mjs '<password>'");
  console.error(`Password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`);
  process.exit(1);
}

const salt = crypto.randomBytes(16).toString("base64url");
const iterations = 210000;
const hash = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("base64url");
console.log("pbkdf2$sha256$" + iterations + "$" + salt + "$" + hash);
