import "./load-env";
import { z } from "zod";
import { getDb } from "../src/db";
import { positionTitle } from "../src/lib/positions";
import { members } from "../src/db/schema";
const roster = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      email: z.email().transform((e) => e.toLowerCase()),
      title: z.string().trim().min(1).max(80),
    }),
  )
  .length(3)
  .parse(JSON.parse(process.env.PRESIDENCY_MEMBERS || "[]"));
if (new Set(roster.map((m) => m.email)).size !== 3)
  throw new Error("Use three distinct member emails.");
const admins = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase());
if (roster.some((m) => admins.includes(m.email)))
  throw new Error("Admin emails must be separate from the presidency roster.");
await getDb()
  .insert(members)
  .values(
    roster.map((m, i) => ({
      ...m,
      title: positionTitle(i),
      id: `member-${i + 1}`,
      sortOrder: i,
      duration: 10,
    })),
  )
  .onConflictDoNothing();
console.log(
  "Presidency roster initialized. Existing members and schedules were preserved.",
);
process.exit(0);
