const fs = require("node:fs/promises");
const path = require("node:path");
const mysql = require("mysql2/promise");
const { connectionOptions } = require("../server/handlers/_shared/db");

async function setup() {
  const { database, ...options } = connectionOptions();
  if (database !== "portfolio") {
    throw new Error("Set DATABASE_URL to the local /portfolio database.");
  }
  const readSql = file => fs.readFile(path.join(__dirname, "..", "docs", file), "utf8");
  const [schema, profile, seed] = await Promise.all([
    readSql("mysql.sql"), readSql("mysql-profile.sql"), readSql("mysql-seed.sql")
  ]);
  // Only this setup connection executes the bundled, multi-statement SQL files.
  const db = await mysql.createConnection({ ...options, multipleStatements: true });
  try {
    const [tables] = await db.query(
      "SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = ?", [database]
    );
    if (tables.length) {
      const names = new Set(tables.map(row => row.TABLE_NAME));
      const required = ["admins", "projects", "certificates", "contact_messages", "analytics_events"];
      if (!required.every(name => names.has(name))) {
        throw new Error("The portfolio database already contains tables but the schema is incomplete. No changes made.");
      }
      await db.query(profile);
      console.log("Local portfolio tables are ready. Existing data left unchanged.");
      return;
    }
    await db.query(schema);
    await db.query(profile);
    await db.beginTransaction();
    try {
      await db.query(seed);
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    }
    console.log("Local portfolio database initialized. Run npm start.");
  } finally {
    await db.end();
  }
}

setup().catch(error => {
  const hints = {
    DB_NOT_CONFIGURED: "Add DATABASE_URL to .env using .env.example.",
    DB_CONFIG_INVALID: "Use a loopback MySQL address in DATABASE_URL.",
    ERR_INVALID_URL: "Check the format of DATABASE_URL in .env.",
    PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED: "Set DB_SERVER_PUBLIC_KEY_PATH in .env to your local MySQL public_key.pem file, then retry.",
    ER_ACCESS_DENIED_ERROR: "Check the local MySQL username and password in .env.",
    ER_DBACCESS_DENIED_ERROR: "Grant the local MySQL user access to the portfolio database.",
    ECONNREFUSED: "Start the local MySQL service and check the port in .env."
  };
  console.error("Database setup failed.", hints[error.code] || error.message);
  process.exitCode = 1;
});
