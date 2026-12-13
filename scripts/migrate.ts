import { mkdir } from "node:fs/promises";
import { databaseTarget, DatabaseConfigurationError } from "../src/db";
import { migrateDatabase } from "../src/db/migrate";

try {
  if (process.argv.includes("--vercel-build")) {
    if (!process.env.VERCEL || !process.env.VERCEL_ENV) {
      throw new DatabaseConfigurationError(
        "Enable Vercel system environment variables in Project Settings.",
      );
    }
    if (process.env.VERCEL_ENV !== "production") process.exit(0);
  } else if (!process.env.VERCEL) {
    await import("./load-env");
  }
  const { url, token } = databaseTarget();
  if (url.startsWith("file:.data/")) await mkdir(".data", { recursive: true });
  await migrateDatabase(url, token);
  console.log("Database migrations applied.");
} catch (error) {
  console.error(
    error instanceof DatabaseConfigurationError
      ? error.message
      : "Database migration failed. Check the target configuration and migration files.",
  );

  process.exitCode = 1;
}
