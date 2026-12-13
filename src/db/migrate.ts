import { createClient, LibsqlError, type Client } from "@libsql/client";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { setTimeout } from "node:timers/promises";

async function applyMigrations(
  client: Client,
  migrations: ReturnType<typeof readMigrationFiles>,
) {
  // Hold the write lock from reading the journal through committing DDL.
  const tx = await client.transaction("write");
  try {
    await tx.execute(`
      CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric
      )
    `);
    const latest = await tx.execute(
      "SELECT max(created_at) AS latest FROM __drizzle_migrations",
    );
    for (const migration of migrations) {
      if (migration.folderMillis <= Number(latest.rows[0].latest)) continue;
      for (const statement of migration.sql) {
        if (statement.trim()) await tx.execute(statement);
      }
      await tx.execute({
        sql: "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)",
        args: [migration.hash, migration.folderMillis],
      });
    }
    await tx.commit();
  } finally {
    tx.close();
  }
}

export async function migrateDatabase(url: string, authToken?: string) {
  const migrations = readMigrationFiles({ migrationsFolder: "./drizzle" });
  for (let attempt = 0; ; attempt++) {
    try {
      // Reopen the connection on retry to release any pending SQLite statements.
      const client = createClient({ url, authToken });
      try {
        await applyMigrations(client, migrations);
        return;
      } finally {
        client.close();
      }
    } catch (error) {
      if (
        attempt >= 5 ||
        !(error instanceof LibsqlError) ||
        error.code !== "SQLITE_BUSY"
      ) {
        throw error;
      }
      await setTimeout(100 * 2 ** attempt);
    }
  }
}
