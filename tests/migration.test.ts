import { expect, it, vi } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDatabase } from "../src/db";
import { migrateDatabase } from "../src/db/migrate";
import { availability, members } from "../src/db/schema";
import { getAuth } from "../src/lib/auth";
import { installationOpen } from "../src/lib/installation";
import { provisionPasswordAccount } from "../src/lib/password-accounts";
import { createSchedulingService } from "../src/lib/service";
import { localInstant } from "../src/lib/time";
it("upgrades existing members and interviews without dropping schedules, history, or overlap guards", async () => {
  const directory = await mkdtemp(join(tmpdir(), "quorum-upgrade-"));
  const { client } = connectDatabase(`file:${directory}/db`);
  async function apply(file: string) {
    for (const statement of (await readFile(`drizzle/${file}`, "utf8")).split(
      "--> statement-breakpoint",
    ))
      if (statement.trim()) await client.execute(statement);
  }
  try {
    for (const file of [
      "0000_initial.sql",
      "0001_interview_overlap_guards.sql",
      "0002_interview_time_index.sql",
      "0003_username_auth.sql",
    ])
      await apply(file);
    await client.execute(
      "INSERT INTO members(id,name,email,title,sort_order,duration) VALUES('old','Original Person','old@example.com','First Counselor',1,10)",
    );
    await client.execute(
      "INSERT INTO availability(id,member_id,weekday,start_minute,end_minute) VALUES('hours','old',1,480,540)",
    );
    await client.execute(
      "INSERT INTO interviews(id,member_id,first_name,last_name,start,end,status,token_hash,created_at) VALUES('booked','old','Test','Person',100,200,'confirmed','hashed',1)",
    );
    await apply("0004_presidency_transitions.sql");
    const people = await client.execute("SELECT title,active FROM members");
    expect(people.rows[0]).toMatchObject({ title: "1st Counselor", active: 1 });
    expect(
      (await client.execute("SELECT host_name,host_title FROM interviews"))
        .rows[0],
    ).toMatchObject({
      host_name: "Original Person",
      host_title: "1st Counselor",
    });
    expect(
      (await client.execute("SELECT * FROM availability")).rows,
    ).toHaveLength(1);
    expect(
      (
        await client.execute(
          "SELECT * FROM sqlite_master WHERE type='trigger' AND name LIKE 'interviews_no_overlap_%'",
        )
      ).rows,
    ).toHaveLength(2);
    expect(
      (await client.execute("PRAGMA foreign_key_check")).rows,
    ).toHaveLength(0);
  } finally {
    client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

it("keeps existing sign-in and booking links after repeat migrations", async () => {
  const directory = await mkdtemp(join(tmpdir(), "quorum-existing-"));
  const url = `file:${directory}/app.db`;
  const legacy = join(directory, "legacy");
  const { client, db } = connectDatabase(url);
  vi.stubEnv("TURSO_DATABASE_URL", url);
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("SETUP_KEY", randomBytes(32).toString("hex"));
  vi.stubEnv("ADMIN_EMAILS", "admin@example.test");
  try {
    await cp("drizzle", legacy, { recursive: true });
    const journalPath = join(legacy, "meta/_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8"));
    journal.entries = journal.entries.filter(
      ({ idx }: { idx: number }) => idx < 5,
    );
    await writeFile(journalPath, JSON.stringify(journal));
    await migrate(db, { migrationsFolder: legacy });
    await provisionPasswordAccount(db, {
      name: "Existing admin",
      email: "admin@example.test",
      username: "existing",
      password: "existing-admin-password",
    });
    await db.insert(members).values({
      id: "member",
      name: "Existing President",
      title: "President",
      email: "president@example.test",
      sortOrder: 0,
    });
    await db.insert(availability).values({
      id: "hours",
      memberId: "member",
      weekday: 1,
      startMinute: 480,
      endMinute: 540,
    });
    const scheduler = createSchedulingService(db);
    const { booking, token } = await scheduler.book(
      {
        firstName: "Existing",
        lastName: "Attendee",
        start: localInstant("2026-12-07", 480)!,
      },
      Date.parse("2026-12-06T18:00:00Z"),
    );

    await migrateDatabase(url);
    await migrateDatabase(url);

    expect(await installationOpen(db)).toBe(false);
    await expect(scheduler.reservation(token)).resolves.toMatchObject({
      id: booking.id,
    });
    await expect(
      getAuth().api.signInUsername({
        body: { username: "existing", password: "existing-admin-password" },
      }),
    ).resolves.toMatchObject({ user: { email: "admin@example.test" } });
  } finally {
    vi.unstubAllEnvs();
    client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
