const { json, options } = require("./_shared/http");
const { requireAdmin, requireSameOrigin, requireCsrf } = require("./_shared/auth");
const { readJsonBody } = require("./_shared/validation");
const { initialProfile, validateProfile } = require("./_shared/profile");
const { readProfile, publishProfile } = require("./_shared/db");

exports.handler = async event => {
  const reply = (status, body) => json(status, body, event, { "cache-control": "no-store" });
  if (event.httpMethod === "OPTIONS") return options(event);
  if (event.httpMethod === "GET") {
    try {
      const row = await readProfile();
      const data = row ? validateProfile({ ...initialProfile(), ...row.content }) : initialProfile();
      return reply(200, { ok: true, data, revision: row?.revision || 0 });
    } catch {
      // Keep the portfolio readable before local database setup. Never save over a failed read.
      return reply(200, { ok: true, data: initialProfile(), revision: null });
    }
  }
  if (event.httpMethod !== "PUT") return reply(405, { ok: false, error: "Method not allowed." });
  const conflict = () => reply(409, { ok: false, error: "Profile changed elsewhere. Reload before saving." });
  try {
    const session = await requireAdmin(event);
    requireSameOrigin(event);
    requireCsrf(event, session);
    const { data, revision } = readJsonBody(event, 384 * 1024) || {};
    if (!Number.isSafeInteger(revision) || revision < 0) return reply(422, { ok: false, error: "Invalid profile version." });
    const content = validateProfile(data);
    if (!await publishProfile(content, revision)) return conflict();
    return reply(200, { ok: true, data: content, revision: revision + 1 });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return conflict();
    const status = err.statusCode || 503;
    const error = status === 422 ? err.message : ({
      400: "Invalid profile request.", 401: "Sign in to edit your portfolio.",
      403: "Request not authorized.", 413: "Profile too large. Use a smaller photo."
    }[status] || "Could not save the profile. Check MySQL and run npm run db:setup.");
    return reply(status, { ok: false, error });
  }
};
