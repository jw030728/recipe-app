import { spawn } from "node:child_process";
import { setTimeout } from "node:timers/promises";

// Test URLs/keys only. Next.js gives these inherited variables precedence over .env.local.
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_auth_fixture",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3101",
  SUPABASE_SECRET_KEY: "sb_secret_local_fixture_only",
  HANKKI_AUTH_E2E: "1",
};
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} failed (${code})`)),
    );
  });
}
const fixture = spawn(
  process.execPath,
  ["--experimental-strip-types", "tests/fixtures/supabase-server.mjs"],
  { env, stdio: "inherit" },
);
try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (fixture.exitCode !== null)
      throw new Error("Auth fixture exited before startup");
    try {
      const response = await fetch("http://127.0.0.1:54329/__test/ready");
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await setTimeout(100);
  }
  if (!ready) throw new Error("Auth fixture did not become ready");
  await run("npm", ["run", "build"]);
  await run("npx", [
    "playwright",
    "test",
    "--config=playwright.auth.config.ts",
    ...process.argv.slice(2),
  ]);
  console.log(
    "PASS: SDK/cookie/UI integration against a local HTTP test double. No hosted users, emails or DB were created.",
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  fixture.kill("SIGTERM");
}
