import "./load-env";
import { migrate } from "drizzle-orm/libsql/migrator";
import { mkdir } from "node:fs/promises";
import { getDb } from "../src/db";
if (!process.env.TURSO_DATABASE_URL)
  throw new Error("Set TURSO_DATABASE_URL before migrating.");
if (process.env.TURSO_DATABASE_URL.startsWith("file:.data/"))
  await mkdir(".data", { recursive: true });
await migrate(getDb(), { migrationsFolder: "./drizzle" });
console.log("Database migrations applied.");
process.exit(0);
