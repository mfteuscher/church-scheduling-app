import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export function connectDatabase(url: string, authToken?: string) {
  const client = createClient({ url, authToken });
  return { client, db: drizzle(client, { schema }) };
}
export type Database = ReturnType<typeof connectDatabase>["db"];
let connection: ReturnType<typeof connectDatabase> | undefined;
export function databaseEnabled() {
  return !process.env.VERCEL || process.env.VERCEL_ENV === "production";
}

export class DatabaseConfigurationError extends Error {}

export function databaseTarget() {
  if (!databaseEnabled()) {
    throw new DatabaseConfigurationError(
      "Database access is disabled on previews.",
    );
  }
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } = process.env;
  if (
    process.env.VERCEL &&
    (!url || !/^libsql:\/\/|^https:\/\//.test(url) || !token)
  ) {
    throw new DatabaseConfigurationError(
      "Connect a Turso database to the Vercel production environment.",
    );
  }
  if (!url)
    throw new DatabaseConfigurationError(
      "Set TURSO_DATABASE_URL before accessing the database.",
    );
  return { url, token };
}

export function getDb() {
  const { url, token } = databaseTarget();
  return (connection ??= connectDatabase(url, token)).db;
}
