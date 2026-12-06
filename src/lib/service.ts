import { randomBytes, randomUUID, createHash } from "node:crypto";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import { availability, exceptions, interviews, members } from "@/db/schema";
import {
  assignMember,
  isWithinAvailability,
  slotsForDate,
  type Snapshot,
} from "./scheduling";
import { bookingLimit, localDate, localInstant } from "./time";
import { AppError } from "./errors";

type Store = Pick<Database, "select" | "insert" | "update" | "delete">;
export const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const name = z
  .string()
  .trim()
  .min(1, "Enter your first and last name.")
  .max(80)
  .refine((s) => !/[\u0000-\u001f\u007f]/.test(s), "Enter a valid name.");
export const bookingInput = z.object({
  firstName: name,
  lastName: name,
  start: z.number().int().positive(),
  memberId: z.string().max(100).optional(),
  end: z.number().int().positive().optional(),
});
export const namesInput = z.object({ firstName: name, lastName: name });
export const scheduleInput = z
  .object({
    memberId: z.string().min(1),
    duration: z.number().int().min(10).max(180),
    windows: z
      .array(
        z.object({
          weekday: z.number().int().min(0).max(6),
          startMinute: z.number().int().min(0).max(1439),
          endMinute: z.number().int().min(1).max(1440),
        }),
      )
      .max(28),
    dates: z.array(z.iso.date()).max(366),
  })
  .superRefine((data, ctx) => {
    data.windows.forEach((w, i) => {
      if (w.endMinute <= w.startMinute)
        ctx.addIssue({
          code: "custom",
          message: "Each availability period must end after it starts.",
          path: ["windows", i],
        });
      if (
        data.windows.some(
          (other, j) =>
            j < i &&
            other.weekday === w.weekday &&
            other.startMinute < w.endMinute &&
            other.endMinute > w.startMinute,
        )
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Availability periods cannot overlap.",
          path: ["windows", i],
        });
      }
    });
  });
export async function readSnapshot(
  db: Store,
  bounds?: { from: number; until: number },
): Promise<Snapshot> {
  // A write transaction supplies a consistent snapshot when used during mutations.
  const roster = await db
    .select()
    .from(members)
    .where(bounds ? eq(members.active, true) : undefined)
    .orderBy(asc(members.sortOrder));
  const hours = await db.select().from(availability);
  const blocked = await db.select().from(exceptions);
  const bookings = await db
    .select()
    .from(interviews)
    .where(
      bounds
        ? and(
            eq(interviews.status, "confirmed"),
            gte(interviews.start, bounds.from),
            lte(interviews.start, bounds.until),
          )
        : undefined,
    );
  return {
    members: roster,
    availability: hours,
    exceptions: blocked,
    interviews: bookings,
  };
}
export async function findReservation(db: Store, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new AppError("This reservation link is invalid.", 404);
  const [booking] = await db
    .select()
    .from(interviews)
    .where(eq(interviews.tokenHash, tokenHash(token)));
  if (!booking) throw new AppError("This reservation link is invalid.", 404);
  return booking;
}
export function createSchedulingService(db: Database) {
  return {
    snapshot: () => readSnapshot(db),
    availabilitySnapshot: (now = Date.now()) =>
      readSnapshot(db, {
        from: localInstant(localDate(now), 0)!,
        until: bookingLimit(now),
      }),
    reservation: (token: string) => findReservation(db, token),
    async book(input: unknown, now = Date.now()) {
      const data = bookingInput.parse(input);
      const token = randomBytes(32).toString("base64url");
      const booking = await db.transaction(async (tx) => {
        const snapshot = await readSnapshot(tx, {
          from: localInstant(localDate(now), 0)!,
          until: bookingLimit(now),
        });
        const choices = slotsForDate(
          snapshot,
          localDate(data.start),
          now,
        ).filter(
          (s) =>
            s.start === data.start &&
            (!data.memberId || s.memberId === data.memberId),
        );
        const slot = assignMember(snapshot, choices);
        if (!slot || (data.end !== undefined && slot.end !== data.end))
          throw new AppError(
            "That time is no longer available. Please choose another.",
            409,
          );
        const booking = {
          id: randomUUID(),
          ...slot,
          firstName: data.firstName,
          lastName: data.lastName,
          hostName: snapshot.members.find((m) => m.id === slot.memberId)!.name,
          hostTitle: snapshot.members.find((m) => m.id === slot.memberId)!
            .title,
          approvedOutsideAvailability: false,
          status: "confirmed" as const,
          tokenHash: tokenHash(token),
          createdAt: now,
        };
        await tx.insert(interviews).values(booking);
        return booking;
      });
      return { booking, token };
    },
    async edit(
      ref: { token: string } | { id: string },
      input: unknown,
      privileged = false,
      now = Date.now(),
    ) {
      const data = z
        .object({
          action: z.enum(["rename", "reschedule", "cancel"]),
          firstName: name.optional(),
          lastName: name.optional(),
          start: z.number().int().positive().optional(),
          memberId: z.string().max(100).optional(),
          end: z.number().int().positive().optional(),
        })
        .parse(input);
      return db.transaction(async (tx) => {
        const booking =
          "token" in ref
            ? await findReservation(tx, ref.token)
            : (
                await tx
                  .select()
                  .from(interviews)
                  .where(eq(interviews.id, ref.id))
              )[0];
        if (!booking) throw new AppError("Interview not found.", 404);
        if (!privileged && booking.start <= now)
          throw new AppError(
            "This interview has started. Contact the presidency to make changes.",
            403,
          );
        if (booking.status === "canceled")
          throw new AppError("This interview has been canceled.", 409);
        if (data.action === "cancel") {
          await tx
            .update(interviews)
            .set({ status: "canceled" })
            .where(eq(interviews.id, booking.id));
          return { ...booking, status: "canceled" as const };
        }
        const names =
          data.firstName !== undefined || data.lastName !== undefined
            ? namesInput.parse({
                firstName: data.firstName,
                lastName: data.lastName,
              })
            : { firstName: booking.firstName, lastName: booking.lastName };
        let slot = {
          memberId: booking.memberId,
          start: booking.start,
          end: booking.end,
        };
        if (data.action === "reschedule") {
          if (!data.start) throw new AppError("Choose an interview time.");
          const snapshot = await readSnapshot(tx, {
            from: localInstant(localDate(now), 0)!,
            until: bookingLimit(now),
          });
          const choices = slotsForDate(
            snapshot,
            localDate(data.start),
            now,
            booking.id,
          ).filter(
            (s) =>
              s.start === data.start &&
              (!data.memberId || s.memberId === data.memberId),
          );
          const selected = assignMember(snapshot, choices, booking.id);
          if (
            !selected ||
            (data.end !== undefined && selected.end !== data.end)
          )
            throw new AppError(
              "That time is no longer available. Your original interview has been kept.",
              409,
            );
          slot = selected;
        }
        await tx
          .update(interviews)
          .set({
            ...slot,
            ...names,
            ...(data.action === "reschedule"
              ? {
                  hostName: (
                    await tx
                      .select()
                      .from(members)
                      .where(eq(members.id, slot.memberId))
                  )[0].name,
                  hostTitle: (
                    await tx
                      .select()
                      .from(members)
                      .where(eq(members.id, slot.memberId))
                  )[0].title,
                  approvedOutsideAvailability: false,
                }
              : {}),
          })
          .where(eq(interviews.id, booking.id));
        return { ...booking, ...slot, ...names };
      });
    },
    async saveSchedule(input: unknown) {
      const data = scheduleInput.parse(input);
      return db.transaction(async (tx) => {
        if (
          !(
            await tx
              .select()
              .from(members)
              .where(
                and(eq(members.id, data.memberId), eq(members.active, true)),
              )
          )[0]
        )
          throw new AppError("Member not found.", 404);
        await tx
          .update(members)
          .set({ duration: data.duration })
          .where(eq(members.id, data.memberId));
        await tx
          .delete(availability)
          .where(eq(availability.memberId, data.memberId));
        if (data.windows.length)
          await tx.insert(availability).values(
            data.windows.map((w) => ({
              ...w,
              id: randomUUID(),
              memberId: data.memberId,
            })),
          );
        await tx
          .delete(exceptions)
          .where(eq(exceptions.memberId, data.memberId));
        if (data.dates.length)
          await tx.insert(exceptions).values(
            [...new Set(data.dates)].map((date) => ({
              id: randomUUID(),
              date,
              memberId: data.memberId,
            })),
          );
        const snapshot = await readSnapshot(tx);
        return {
          conflicts: snapshot.interviews.filter(
            (i) =>
              i.memberId === data.memberId &&
              i.status === "confirmed" &&
              i.start > Date.now() &&
              !isWithinAvailability(snapshot, i),
          ).length,
        };
      });
    },
  };
}
