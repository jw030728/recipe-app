import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import assert from "node:assert/strict";
import { localIngredients } from "../src/features/ingredients/data/local-ingredients.ts";

// Always a new network-isolated container. Cannot target a hosted Supabase database.
const name = `hankki-rls-test-${randomUUID()}`;
function docker(args, input) {
  return execFileSync("docker", args, {
    input,
    encoding: "utf8",
    timeout: 120_000,
    stdio: ["pipe", "pipe", "pipe"],
  });
}
function sql(source) {
  const result = execFileSync(
    "docker",
    [
      "exec",
      "-i",
      name,
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "--no-psqlrc",
    ],
    {
      input: source,
      encoding: "utf8",
      timeout: 120_000,
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  return result;
}
try {
  docker([
    "run",
    "--rm",
    "-d",
    "--name",
    name,
    "--network",
    "none",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:17-alpine",
  ]);
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      // The image starts/stops a temporary socket-only server while initializing.
      // Require TCP readiness so tests only use the final PostgreSQL process.
      docker(["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]);
      ready = true;
      break;
    } catch {
      await setTimeout(500);
    }
  }
  if (!ready) throw new Error("Local PostgreSQL did not become ready");
  sql(
    readFileSync(
      new URL("../supabase/tests/bootstrap.sql", import.meta.url),
      "utf8",
    ),
  );
  for (const migration of readdirSync(
    new URL("../supabase/migrations/", import.meta.url),
  )
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    sql(
      readFileSync(
        new URL(`../supabase/migrations/${migration}`, import.meta.url),
        "utf8",
      ),
    );
    console.log(`Applied locally: ${migration}`);
  }
  const catalog = docker([
    "exec",
    name,
    "psql",
    "-U",
    "postgres",
    "-At",
    "-c",
    "select json_agg(row_to_json(d) order by d.id) from public.ingredient_definitions d",
  ]);
  assert.deepEqual(
    JSON.parse(catalog),
    localIngredients
      .map((i) => ({
        id: i.id,
        canonical_name: i.canonicalName,
        aliases: [...i.aliases],
      }))
      .sort((a, b) => a.id.localeCompare(b.id, "en")),
  );
  console.log(
    "PASS: database dictionary exactly matches the local ingredient catalog",
  );
  let assertionCount = 1;
  for (const testFile of [
    "user-data.sql",
    "preferences.sql",
    "private-recipes.sql",
    "public-recipes.sql",
    "community-interactions.sql",
    "recipe-import.sql",
  ]) {
    const result = spawnSync(
      "docker",
      [
        "exec",
        "-i",
        name,
        "psql",
        "-U",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "--no-psqlrc",
      ],
      {
        input: readFileSync(
          new URL(`../supabase/tests/${testFile}`, import.meta.url),
          "utf8",
        ),
        encoding: "utf8",
        timeout: 120_000,
      },
    );
    if (result.status !== 0)
      throw new Error(
        result.stderr || result.error?.message || "SQL assertions failed",
      );
    const assertions = result.stderr
      .split("\n")
      .filter((line) => line.includes("PASS:"));
    for (const line of assertions) console.log(line.replace(/^NOTICE:\s*/, ""));
    assertionCount += assertions.length;
  }
  console.log(`${assertionCount} local database assertions passed.`);
  console.log(
    "PASS: local PostgreSQL migration + RLS/ownership/import tests. Hosted Supabase was NOT modified.",
  );
} catch (error) {
  console.error(
    "Local database tests failed:",
    error.stderr?.toString() ?? error.message,
  );
  process.exitCode = 1;
} finally {
  try {
    docker(["rm", "-f", name]);
  } catch {
    /* Container may already have been removed. */
  }
}
