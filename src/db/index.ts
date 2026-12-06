import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export function connectDatabase(url: string, authToken?: string) {
  const client = createClient({ url, authToken });
  return { client, db: drizzle(client, { schema }) };
}
export type Database = ReturnType<typeof connectDatabase>["db"];
let connection: ReturnType<typeof connectDatabase> | undefined;
export function getDb() {
  if (!process.env.TURSO_DATABASE_URL)
    throw new Error("Database is not configured.");
  if (
    process.env.VERCEL &&
    !process.env.TURSO_DATABASE_URL.startsWith("libsql://") &&
    !process.env.TURSO_DATABASE_URL.startsWith("https://")
  ) {
    throw new Error("Vercel requires a remote Turso database.");
  }
  return (connection ??= connectDatabase(
    process.env.TURSO_DATABASE_URL,
    process.env.TURSO_AUTH_TOKEN,
  )).db;
}
