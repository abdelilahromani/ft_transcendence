import "dotenv/config";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

function run(args, env) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Test command exited with ${result.signal ?? result.status}`);
  }
}

async function main() {
  const testUrl = URL.parse(process.env.TEST_DATABASE_URL ?? "");
  const database = testUrl && decodeURIComponent(testUrl.pathname.slice(1));
  if (!testUrl || !["postgres:", "postgresql:"].includes(testUrl.protocol) ||
      !database || !/_tests?$/.test(database)) {
    throw new Error("Set TEST_DATABASE_URL to a dedicated PostgreSQL database ending in _test or _tests.");
  }

  const appUrl = URL.parse(process.env.DATABASE_URL ?? "");
  if (database === process.env.POSTGRES_DB ||
      (appUrl && database === decodeURIComponent(appUrl.pathname.slice(1)))) {
    throw new Error("TEST_DATABASE_URL must use a different database from the application.");
  }

  const client = new pg.Client({ connectionString: testUrl.href, connectionTimeoutMillis: 5_000 });
  await client.connect();
  try {
    // Keep the suite's shared fixtures isolated from other runs on this database.
    const { rows: [connection] } = await client.query(`
      SELECT current_database() AS database,
             pg_try_advisory_lock(hashtext('teamroom backend tests'), 1) AS locked,
             to_regclass('public.users') IS NOT NULL AS has_users
    `);
    if (connection.database !== database || !connection.locked) {
      throw new Error("Could not reserve the dedicated test database for this run.");
    }
    if (connection.has_users) {
      const { rowCount } = await client.query("SELECT 1 FROM public.users LIMIT 1");
      if (rowCount) {
        throw new Error("The test database already contains users. Use a fresh, unseeded test database.");
      }
    }

    const env = {
      ...process.env,
      DATABASE_URL: testUrl.href,
      NODE_ENV: "test",
      JWT_SECRET: "teamroom-local-test-secret",
      BREVO_API_KEY: "",
    };
    const prisma = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
    run([prisma, "migrate", "deploy", "--config", "prisma7.config.ts"], env);
    run([prisma, "generate", "--config", "prisma7.config.ts"], env);

    const selectedFiles = process.argv.slice(2);
    const testFiles = selectedFiles.length ? selectedFiles : readdirSync("tests")
      .filter((file) => file.endsWith(".test.ts"))
      .sort()
      .map((file) => `tests/${file}`);
    run(["--import", "tsx", "--test", "--test-concurrency=1", ...testFiles], env);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
