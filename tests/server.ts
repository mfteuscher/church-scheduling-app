// Isolated browser-test fixture. Never imported by application code.
import { provisionPasswordAccount } from "../src/lib/password-accounts";
import { spawn } from "node:child_process";
import { availability, invitations, session, user } from "../src/db/schema";
import { fixture } from "./fixtures";
const ctx = await fixture();
const now = new Date();
await ctx.db.delete(availability);
await ctx.db.insert(availability).values(
  ["m1", "m2", "m3"].flatMap((memberId) =>
    Array.from({ length: 7 }, (_, weekday) => ({
      id: `${memberId}-${weekday}`,
      memberId,
      weekday,
      startMinute: 8 * 60,
      endMinute: 22 * 60,
    })),
  ),
);
for (const person of [
  { id: "admin", email: "michael@example.com", name: "Michael Admin" },
  { id: "presidency", email: "first@example.com", name: "John First" },
  { id: "stranger", email: "stranger@example.com", name: "Stranger" },
  { id: "resuming", email: "resuming@example.com", name: "Resuming Member" },
  {
    id: "new-onboarding",
    email: "no-adoption@example.com",
    name: "No Adoption Member",
  },
]) {
  await ctx.db
    .insert(user)
    .values({ ...person, emailVerified: true, createdAt: now, updatedAt: now });
  await ctx.db.insert(session).values({
    id: `session-${person.id}`,
    token: `test-token-${person.id}`,
    userId: person.id,
    expiresAt: new Date(now.getTime() + 86_400_000),
    createdAt: now,
    updatedAt: now,
  });
}
await ctx.db.insert(invitations).values({
  id: "saved-onboarding",
  position: 0,
  email: "resuming@example.com",
  tokenHash: "browser-fixture-saved-invitation",
  outgoingId: "m1",
  claimedUserId: "resuming",
  status: "pending",
  createdAt: now.getTime(),
  expiresAt: now.getTime() + 7 * 86400000,
  draft: JSON.stringify({
    memberId: "onboarding",
    duration: 20,
    windows: [{ weekday: 1, startMinute: 480, endMinute: 540 }],
    dates: [],
  }),
});
process.env.ADMIN_EMAILS = "michael@example.com,password@example.com";
await provisionPasswordAccount(ctx.db, {
  name: "Password Admin",
  email: "michael@example.com",
  username: "admin",
  password: "test-password-only-123",
});
await ctx.db.insert(session).values({
  id: "session-admin",
  token: "test-token-admin",
  userId: "admin",
  expiresAt: new Date(now.getTime() + 86_400_000),
  createdAt: now,
  updatedAt: now,
});
await provisionPasswordAccount(ctx.db, {
  name: "Password Admin",
  email: "password@example.com",
  username: "passwordadmin",
  password: "test-password-only-123",
});
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "4100", "-H", "127.0.0.1"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      TURSO_DATABASE_URL: ctx.url,
      TURSO_AUTH_TOKEN: "",
      BETTER_AUTH_URL: "http://127.0.0.1:4100",
      BETTER_AUTH_SECRET: "e2e-only-secret-that-is-at-least-32-characters",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      ADMIN_EMAILS: "michael@example.com,password@example.com",
      CHURCH_LOCATION: "142nd Ward Chapel",
    },
  },
);
let closing = false;
async function close(code: number) {
  if (closing) return;
  closing = true;
  await ctx.close();
  process.exit(code);
}
process.on("SIGTERM", () => child.kill("SIGTERM"));
process.on("SIGINT", () => child.kill("SIGTERM"));
child.on("exit", (code) => void close(code || 0));
