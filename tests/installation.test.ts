import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { connectDatabase } from "../src/db";
import { migrateDatabase } from "../src/db/migrate";
import { claimInstallation, installationOpen } from "../src/lib/installation";
import { getAuth } from "../src/lib/auth";

it("serializes initialization and lets only the installer create the first administrator", async () => {
  const directory = await mkdtemp(join(tmpdir(), "quorum-install-"));
  const url = `file:${directory}/app.db`;
  const setupKey = randomBytes(32).toString("base64");
  vi.stubEnv("TURSO_DATABASE_URL", url);
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("base64"));
  vi.stubEnv("SETUP_KEY", setupKey);
  vi.stubEnv("ADMIN_EMAILS", "admin@example.test");
  const data = {
    setupKey,
    name: "Organizer",
    password: "test-account-password",
  };
  try {
    const migrate = () =>
      promisify(execFile)(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", "scripts/migrate.ts"],
        { env: { ...process.env, TURSO_AUTH_TOKEN: "" } },
      );
    await Promise.all([migrate(), migrate()]);
    const first = connectDatabase(url);
    const second = connectDatabase(url);
    try {
      expect(await installationOpen(first.db)).toBe(true);
      await expect(
        claimInstallation(first.db, {
          ...data,
          setupKey: "incorrect",
          username: "intruder",
        }),
      ).rejects.toMatchObject({ status: 403 });

      const attempts = await Promise.allSettled([
        claimInstallation(first.db, { ...data, username: "organizer1" }),
        claimInstallation(second.db, { ...data, username: "organizer2" }),
      ]);
      expect(
        attempts.filter((attempt) => attempt.status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        attempts.find((attempt) => attempt.status === "rejected"),
      ).toMatchObject({
        reason: { status: 409 },
      });
      const winner =
        attempts[0].status === "fulfilled" ? "organizer1" : "organizer2";
      await migrateDatabase(url);
      expect(await installationOpen(second.db)).toBe(false);
      await expect(
        getAuth().api.signInUsername({
          body: { username: winner, password: data.password },
        }),
      ).resolves.toMatchObject({ user: { email: "admin@example.test" } });
    } finally {
      first.client.close();
      second.client.close();
    }
  } finally {
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  }
});
