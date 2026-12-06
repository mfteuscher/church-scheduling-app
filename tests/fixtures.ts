import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDatabase } from "../src/db";
import { availability, members } from "../src/db/schema";
export async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "quorum-test-"));
  const url = `file:${directory}/test.db`;
  const { db, client } = connectDatabase(url);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(members).values([
    {
      id: "m1",
      name: "John First",
      email: "first@example.com",
      title: "President",
      sortOrder: 0,
      duration: 10,
    },
    {
      id: "m2",
      name: "James Second",
      email: "second@example.com",
      title: "First Counselor",
      sortOrder: 1,
      duration: 10,
    },
    {
      id: "m3",
      name: "Peter Third",
      email: "third@example.com",
      title: "Second Counselor",
      sortOrder: 2,
      duration: 10,
    },
  ]);
  await db
    .insert(availability)
    .values(
      ["m1", "m2", "m3"].map((memberId) => ({
        id: `a-${memberId}`,
        memberId,
        weekday: 1,
        startMinute: 8 * 60,
        endMinute: 9 * 60,
      })),
    );
  return {
    db,
    client,
    url,
    async close() {
      client.close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}
