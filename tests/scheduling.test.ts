import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { fixture } from "./fixtures";
import { connectDatabase } from "../src/db";
import { interviews, members } from "../src/db/schema";
import { createSchedulingService, tokenHash } from "../src/lib/service";
import { isWithinAvailability, slotsForDate } from "../src/lib/scheduling";
import { bookingLimit, localDate, localInstant, MINUTE } from "../src/lib/time";
import { calendarEvent } from "../src/lib/calendar";
const now = Date.parse("2026-12-06T18:00:00Z");
const start = localInstant("2026-12-07", 8 * 60)!;
let ctx: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => {
  ctx = await fixture();
});
afterEach(async () => {
  await ctx.close();
});
const payload = (time = start, memberId?: string) => ({
  firstName: "Ada",
  lastName: "Lovelace",
  start: time,
  ...(memberId ? { memberId } : {}),
});
describe("booking and database invariants", () => {
  it("uses the fixed tie order, hashes edit tokens, and preserves ten-minute duration", async () => {
    const { booking, token } = await createSchedulingService(ctx.db).book(
      payload(),
      now,
    );
    expect(booking.memberId).toBe("m1");
    expect(booking.end - booking.start).toBe(10 * MINUTE);
    expect(booking.tokenHash).toBe(tokenHash(token));
    expect(booking.tokenHash).not.toContain(token);
    expect((await createSchedulingService(ctx.db).reservation(token)).id).toBe(
      booking.id,
    );
  });
  it("allows concurrent interviews for different members and rejects duplicate member/time bookings", async () => {
    const service = createSchedulingService(ctx.db);
    await service.book(payload(start, "m1"), now);
    await service.book(payload(start, "m2"), now);
    await expect(service.book(payload(start, "m1"), now)).rejects.toThrow(
      "no longer available",
    );
    expect(await ctx.db.select().from(interviews)).toHaveLength(2);
  });
  it("rejects overlap at the database level even if application validation is bypassed", async () => {
    const { booking } = await createSchedulingService(ctx.db).book(
      payload(start, "m1"),
      now,
    );
    await expect(
      ctx.db
        .insert(interviews)
        .values({
          ...booking,
          id: "overlap",
          tokenHash: "other",
          start: start + 5 * MINUTE,
          end: start + 20 * MINUTE,
        }),
    ).rejects.toThrow();
    await ctx.db
      .insert(interviews)
      .values({
        ...booking,
        id: "adjacent",
        tokenHash: "adjacent",
        start: booking.end,
        end: booking.end + 10 * MINUTE,
      });
  });
  it("does not allow a conflicting update to move an interview over another", async () => {
    const service = createSchedulingService(ctx.db);
    await service.book(payload(start, "m1"), now);
    const second = await service.book(payload(start + 10 * MINUTE, "m1"), now);
    await expect(
      ctx.db
        .update(interviews)
        .set({ start: start + 5 * MINUTE })
        .where(eq(interviews.id, second.booking.id)),
    ).rejects.toThrow();
  });
  it("survives two connections racing for the same opening", async () => {
    const other = connectDatabase(ctx.url);
    try {
      const results = await Promise.allSettled([
        createSchedulingService(ctx.db).book(payload(start, "m1"), now),
        createSchedulingService(other.db).book(payload(start, "m1"), now),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await ctx.db.select().from(interviews)).toHaveLength(1);
    } finally {
      other.client.close();
    }
  });
  it("consolidates onto an occupied member, then chooses fewer interviews among occupied members", async () => {
    const service = createSchedulingService(ctx.db);
    await service.book(payload(start, "m1"), now);
    expect(
      (await service.book(payload(start + 10 * MINUTE), now)).booking.memberId,
    ).toBe("m1");
    await service.book(payload(start, "m2"), now);
    expect(
      (await service.book(payload(start + 20 * MINUTE), now)).booking.memberId,
    ).toBe("m2");
  });
  it("keeps the original reservation after a failed reschedule", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(start, "m1"), now);
    await service.book(payload(start + 10 * MINUTE, "m1"), now);
    await expect(
      service.edit(
        { token: first.token },
        { action: "reschedule", start: start + 10 * MINUTE, memberId: "m1" },
        false,
        now,
      ),
    ).rejects.toThrow("original interview has been kept");
    expect((await service.reservation(first.token)).start).toBe(start);
  });
  it("can move to a different member and keeps the same private link", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(start, "m1"), now);
    await service.edit(
      { token: first.token },
      { action: "reschedule", start, memberId: "m2" },
      false,
      now,
    );
    expect((await service.reservation(first.token)).memberId).toBe("m2");
  });
  it("cancels and reopens the slot, while rejecting subsequent edits", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(start, "m1"), now);
    await service.edit(
      { token: first.token },
      { action: "cancel" },
      false,
      now,
    );
    expect(
      (await service.book(payload(start, "m1"), now)).booking.memberId,
    ).toBe("m1");
    await expect(
      service.edit(
        { token: first.token },
        { action: "rename", firstName: "New", lastName: "Name" },
        false,
        now,
      ),
    ).rejects.toThrow("canceled");
  });
  it("enforces the start cutoff for attendees but permits presidency edits", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(), now);
    await expect(
      service.edit({ token: first.token }, { action: "cancel" }, false, start),
    ).rejects.toThrow("started");
    await service.edit(
      { id: first.booking.id },
      { action: "cancel" },
      true,
      start,
    );
    expect((await service.reservation(first.token)).status).toBe("canceled");
  });
  it("rejects unknown links and validates both names", async () => {
    const service = createSchedulingService(ctx.db);
    await expect(service.reservation("bad")).rejects.toThrow("invalid");
    await expect(service.reservation("a".repeat(43))).rejects.toThrow(
      "invalid",
    );
    await expect(
      service.book({ ...payload(), firstName: "  " }, now),
    ).rejects.toThrow();
    await expect(
      service.book({ ...payload(), lastName: "\r\n" }, now),
    ).rejects.toThrow();
  });
});
describe("availability and duration", () => {
  it("blocks a date without deleting an existing interview", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(start, "m1"), now);
    await service.saveSchedule({
      memberId: "m1",
      duration: 10,
      windows: [{ weekday: 1, startMinute: 480, endMinute: 540 }],
      dates: ["2026-12-07"],
    });
    const snapshot = await service.snapshot();
    expect(isWithinAvailability(snapshot, first.booking)).toBe(false);
    expect((await service.reservation(first.token)).status).toBe("confirmed");
    expect(
      slotsForDate(snapshot, "2026-12-07", now).filter(
        (s) => s.memberId === "m1",
      ),
    ).toHaveLength(0);
    expect(
      slotsForDate(snapshot, "2026-12-14", now).filter(
        (s) => s.memberId === "m1",
      ),
    ).toHaveLength(6);
  });
  it("preserves old durations and excludes overlaps after changing duration", async () => {
    const service = createSchedulingService(ctx.db);
    const first = await service.book(payload(start, "m1"), now);
    await ctx.db
      .update(members)
      .set({ duration: 20 })
      .where(eq(members.id, "m1"));
    const slots = slotsForDate(
      await service.snapshot(),
      "2026-12-07",
      now,
    ).filter((s) => s.memberId === "m1");
    expect(slots.map((s) => s.start)).toEqual([
      start + 20 * MINUTE,
      start + 40 * MINUTE,
    ]);
    expect((await service.reservation(first.token)).end).toBe(
      start + 10 * MINUTE,
    );
  });
  it("rejects a stale duration rather than silently booking a longer interview", async () => {
    await ctx.db
      .update(members)
      .set({ duration: 20 })
      .where(eq(members.id, "m1"));
    await expect(
      createSchedulingService(ctx.db).book(
        { ...payload(start, "m1"), end: start + 10 * MINUTE },
        now,
      ),
    ).rejects.toThrow("no longer available");
  });
  it("validates overlapping weekly hours and invalid durations", async () => {
    const service = createSchedulingService(ctx.db);
    await expect(
      service.saveSchedule({
        memberId: "m1",
        duration: 5,
        windows: [],
        dates: [],
      }),
    ).rejects.toThrow();
    await expect(
      service.saveSchedule({
        memberId: "m1",
        duration: 10,
        windows: [
          { weekday: 1, startMinute: 480, endMinute: 540 },
          { weekday: 1, startMinute: 500, endMinute: 550 },
        ],
        dates: [],
      }),
    ).rejects.toThrow("overlap");
  });
  it("enforces the 60-day window and excludes past openings", async () => {
    const snapshot = await createSchedulingService(ctx.db).snapshot();
    expect(slotsForDate(snapshot, "2027-02-08", now)).toHaveLength(0);
    expect(slotsForDate(snapshot, "2026-11-30", now)).toHaveLength(0);
    expect(bookingLimit(now)).toBe(localInstant("2027-02-04", 11 * 60));
  });
});
describe("time zones and calendar export", () => {
  it("keeps weekly hours at the same church-local time across daylight saving", () => {
    expect(
      localInstant("2027-03-08", 8 * 60)! - localInstant("2027-03-15", 8 * 60)!,
    ).toBe(-(7 * 24 - 1) * 60 * MINUTE);
    expect(localInstant("2027-03-14", 2 * 60 + 30)).toBeNull();
    expect(localDate(Date.parse("2026-12-08T01:00:00Z"))).toBe("2026-12-07");
  });
  it("exports UTC times, stable UID, escaped text, CRLF and the full private edit link", async () => {
    const { booking } = await createSchedulingService(ctx.db).book(
      payload(),
      now,
    );
    const link = "https://example.com/reservation/" + "a".repeat(43);
    const ics = calendarEvent(
      booking,
      "First, Member",
      link,
      "Church; Utah",
      now,
    );
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTART:20261207T150000Z");
    expect(unfolded).toContain(`UID:${booking.id}@quorum`);
    expect(unfolded).toContain(link);
    expect(unfolded).toContain("Church\\; Utah");
    expect(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(
      true,
    );
  });
});
