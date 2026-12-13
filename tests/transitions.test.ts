import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { fixture } from "./fixtures";
import { createTransitionService } from "../src/lib/transitions";
import { createSchedulingService } from "../src/lib/service";
import { isWithinAvailability, slotsForDate } from "../src/lib/scheduling";
import { accessForEmail } from "../src/lib/access";
import {
  account,
  cancellationNotices,
  members,
  user,
  session,
} from "../src/db/schema";
import { localInstant, MINUTE } from "../src/lib/time";
const now = Date.parse("2026-12-06T18:00:00Z"),
  start = localInstant("2026-12-07", 480)!;
let ctx: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => {
  ctx = await fixture();
  vi.stubEnv("ADMIN_EMAILS", "michael@example.com");
});
afterEach(async () => {
  await ctx.close();
  vi.unstubAllEnvs();
});
async function incoming(email = "new@example.com", position = 0) {
  const service = createTransitionService(ctx.db);
  const invite = await service.create({ position, email }, now);
  const claimed = await service.claim(
    invite.token,
    {
      name: "New Member",
      username: email.split("@")[0],
      password: "private-test-password-123",
    },
    null,
    now,
  );
  const [identity] = await ctx.db
    .select()
    .from(user)
    .where(eq(user.email, email));
  return { service, invite, id: claimed.id, userId: identity.id };
}
async function draft(item: Awaited<ReturnType<typeof incoming>>) {
  await item.service.saveDraft(
    item.id,
    item.userId,
    {
      memberId: "draft",
      duration: 20,
      windows: [{ weekday: 2, startMinute: 600, endMinute: 660 }],
      dates: [],
    },
    now,
  );
}
it("keeps outgoing access until completion, transfers selected interviews outside hours, and cancels others with text notes", async () => {
  const bookings = createSchedulingService(ctx.db);
  const adopted = await bookings.book(
    { firstName: "Adopt", lastName: "Person", start, memberId: "m1" },
    now,
  );
  const canceled = await bookings.book(
    {
      firstName: "Cancel",
      lastName: "Person",
      start: start + 10 * MINUTE,
      memberId: "m1",
    },
    now,
  );
  const item = await incoming();
  await draft(item);
  expect(await accessForEmail(ctx.db, "first@example.com")).not.toBeNull();
  expect(await accessForEmail(ctx.db, "new@example.com")).toBeNull();
  const before = await item.service.onboarding(item.id, item.userId, now);
  await item.service.finish(
    item.id,
    item.userId,
    { selectedIds: [adopted.booking.id], reviewVersion: before.reviewVersion },
    now,
  );
  expect(await accessForEmail(ctx.db, "first@example.com")).toBeNull();
  const access = await accessForEmail(ctx.db, "new@example.com");
  expect(access?.role).toBe("presidency");
  const moved = await bookings.reservation(adopted.token);
  expect(moved.memberId).toBe(access?.memberId);
  expect(moved.start).toBe(start);
  expect(moved.hostName).toBe("New Member");
  expect(isWithinAvailability(await bookings.snapshot(), moved)).toBe(true);
  expect((await bookings.reservation(canceled.token)).status).toBe("canceled");
  const notes = await ctx.db.select().from(cancellationNotices);
  expect(notes.map((n) => n.interviewId)).toEqual([canceled.booking.id]);
  expect(
    slotsForDate(await bookings.snapshot(), "2026-12-07", now).some(
      (s) => s.memberId === "m1",
    ),
  ).toBe(false);
  await expect(
    item.service.finish(
      item.id,
      item.userId,
      { selectedIds: [], reviewVersion: before.reviewVersion },
      now,
    ),
  ).rejects.toThrow("no longer available");
});
it("preserves historical hosts and invalidates outgoing sessions", async () => {
  const service = createSchedulingService(ctx.db);
  const historical = await service.book(
    { firstName: "Past", lastName: "Person", start, memberId: "m1" },
    now,
  );
  const future = await service
    .book(
      {
        firstName: "Future",
        lastName: "Person",
        start: start + 2 * MINUTE * 60,
        memberId: "m2",
      },
      now,
    )
    .catch(() => null);
  void future;
  await ctx.db.insert(user).values({
    id: "old",
    name: "John",
    email: "first@example.com",
    emailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await ctx.db.insert(session).values({
    id: "old-session",
    token: "old-token",
    userId: "old",
    createdAt: new Date(),
    updatedAt: new Date(),
    expiresAt: new Date(Date.now() + 3600000),
  });
  const later = start + 30 * MINUTE;
  const item = await incoming();
  await draft(item);
  const review = await item.service.onboarding(item.id, item.userId, later);
  await item.service.finish(
    item.id,
    item.userId,
    { selectedIds: [], reviewVersion: review.reviewVersion },
    later,
  );
  const past = await service.reservation(historical.token);
  expect(past.memberId).toBe("m1");
  expect(past.hostName).toBe("John First");
  expect(past.status).toBe("confirmed");
  expect(await ctx.db.select().from(session)).toHaveLength(0);
});
it("requires review again if bookings change and rolls back the complete handoff", async () => {
  const item = await incoming();
  await draft(item);
  const review = await item.service.onboarding(item.id, item.userId, now);
  await createSchedulingService(ctx.db).book(
    { firstName: "Late", lastName: "Booking", start, memberId: "m1" },
    now,
  );
  await expect(
    item.service.finish(
      item.id,
      item.userId,
      { selectedIds: [], reviewVersion: review.reviewVersion },
      now,
    ),
  ).rejects.toThrow("list changed");
  expect(await accessForEmail(ctx.db, "first@example.com")).not.toBeNull();
  expect(await accessForEmail(ctx.db, "new@example.com")).toBeNull();
  expect(await ctx.db.select().from(cancellationNotices)).toHaveLength(0);
});
it("revokes superseded invites and prevents expired or cross-user onboarding", async () => {
  const item = await incoming();
  await expect(
    item.service.onboarding(item.id, "other-user", now),
  ).rejects.toThrow("another account");
  await expect(
    item.service.preview(item.invite.token, now + 8 * 86400000),
  ).rejects.toThrow("expired");
  await item.service.create({ position: 0, email: "another@example.com" }, now);
  await expect(item.service.preview(item.invite.token, now)).rejects.toThrow(
    "no longer available",
  );
});
it("does not permit an invitation to overwrite an existing account password", async () => {
  const item = await incoming();
  await item.service.revoke(item.id);
  const next = await item.service.create(
    { position: 0, email: "new@example.com" },
    now,
  );
  const [before] = await ctx.db
    .select()
    .from(account)
    .where(eq(account.userId, item.userId));
  await expect(
    item.service.claim(
      next.token,
      {
        name: "Intruder",
        username: "intruder",
        password: "overwritten-password-123",
      },
      null,
      now,
    ),
  ).rejects.toThrow("Sign in");
  await item.service.claim(
    next.token,
    {},
    { id: item.userId, email: "new@example.com" },
    now,
  );
  const [after] = await ctx.db
    .select()
    .from(account)
    .where(eq(account.userId, item.userId));
  expect(after.password).toBe(before.password);
});
it("can adopt none, keeps old records archived, and never inherits the outgoing schedule", async () => {
  await createSchedulingService(ctx.db).book(
    { firstName: "Cancel", lastName: "All", start, memberId: "m1" },
    now,
  );
  const item = await incoming();
  await draft(item);
  const review = await item.service.onboarding(item.id, item.userId, now);
  expect(
    await item.service.finish(
      item.id,
      item.userId,
      { selectedIds: [], reviewVersion: review.reviewVersion },
      now,
    ),
  ).toEqual({ adopted: 0, canceled: 1 });
  const [old] = await ctx.db.select().from(members).where(eq(members.id, "m1"));
  expect(old.active).toBe(false);
  const snapshot = await createSchedulingService(ctx.db).availabilitySnapshot(
    now,
  );
  expect(snapshot.members).toHaveLength(3);
  expect(snapshot.members.some((m) => m.id === "m1")).toBe(false);
});

it("saving availability completes a vacant position without an adoption review", async () => {
  await ctx.db.delete(members).where(eq(members.id, "m1"));
  const item = await incoming();
  const result = await item.service.saveSchedule(
    item.id,
    item.userId,
    {
      memberId: "onboarding",
      duration: 20,
      windows: [{ weekday: 1, startMinute: 1080, endMinute: 1200 }],
      dates: ["2026-12-08"],
    },
    now,
  );
  expect(result).toEqual({ conflicts: 0, completed: true });
  const access = await accessForEmail(ctx.db, "new@example.com");
  expect(access?.role).toBe("presidency");
  const snapshot = await createSchedulingService(ctx.db).snapshot();
  expect(
    snapshot.availability.filter((w) => w.memberId === access?.memberId),
  ).toMatchObject([{ weekday: 1, startMinute: 1080, endMinute: 1200 }]);
  expect(
    snapshot.exceptions.filter((e) => e.memberId === access?.memberId),
  ).toMatchObject([{ date: "2026-12-08" }]);
  expect(await ctx.db.select().from(cancellationNotices)).toHaveLength(0);
  await expect(
    item.service.onboarding(item.id, item.userId, now),
  ).rejects.toThrow("no longer available");
});

it("saving a schedule with upcoming interviews keeps the adoption review and outgoing access", async () => {
  await createSchedulingService(ctx.db).book(
    { firstName: "Review", lastName: "Me", start, memberId: "m1" },
    now,
  );
  const item = await incoming();
  const result = await item.service.saveSchedule(
    item.id,
    item.userId,
    { memberId: "onboarding", duration: 10, windows: [], dates: [] },
    now,
  );
  expect(result).toEqual({ conflicts: 0, completed: false });
  expect(await accessForEmail(ctx.db, "new@example.com")).toBeNull();
  expect(await accessForEmail(ctx.db, "first@example.com")).not.toBeNull();
  expect(
    (await item.service.onboarding(item.id, item.userId, now)).draft,
  ).not.toBeNull();
});

it("resuming a saved schedule completes when only past or canceled interviews remain", async () => {
  const bookings = createSchedulingService(ctx.db);
  await bookings.book(
    { firstName: "Past", lastName: "Person", start, memberId: "m1" },
    now,
  );
  const canceled = await bookings.book(
    {
      firstName: "Canceled",
      lastName: "Person",
      start: start + 20 * MINUTE,
      memberId: "m1",
    },
    now,
  );
  await bookings.edit(
    { token: canceled.token },
    { action: "cancel" },
    false,
    now,
  );
  const item = await incoming();
  await draft(item);
  expect(
    await item.service.completeIfEmpty(
      item.id,
      item.userId,
      start + 10 * MINUTE,
    ),
  ).toEqual({ completed: true });
  expect(await accessForEmail(ctx.db, "new@example.com")).not.toBeNull();
  expect(await accessForEmail(ctx.db, "first@example.com")).toBeNull();
  expect(await ctx.db.select().from(cancellationNotices)).toHaveLength(0);
});

it("rechecks for new interviews before automatically completing a saved draft", async () => {
  const item = await incoming();
  await draft(item);
  await createSchedulingService(ctx.db).book(
    { firstName: "New", lastName: "Booking", start, memberId: "m1" },
    now,
  );
  expect(await item.service.completeIfEmpty(item.id, item.userId, now)).toEqual(
    { completed: false },
  );
  expect(await accessForEmail(ctx.db, "new@example.com")).toBeNull();
  expect(await accessForEmail(ctx.db, "first@example.com")).not.toBeNull();
  expect(await ctx.db.select().from(cancellationNotices)).toHaveLength(0);
});
