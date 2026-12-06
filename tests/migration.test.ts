import { expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectDatabase } from "../src/db";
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
