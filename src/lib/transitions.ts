import { randomBytes, randomUUID, createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Database } from "@/db";
import {
  account,
  availability,
  cancellationNotices,
  exceptions,
  interviews,
  invitations,
  members,
  session,
  user,
} from "@/db/schema";
import { AppError } from "./errors";
import { isAdminEmail } from "./access";
import { passwordAccountInput } from "./password-accounts";
import { scheduleInput, tokenHash } from "./service";
import { overlaps } from "./time";
import { positionTitle } from "./positions";
type Store = Pick<Database, "select" | "insert" | "update" | "delete">;
const createInput = z.object({
  position: z.number().int().min(0).max(2),
  email: z.email().transform((s) => s.toLowerCase()),
});
async function invitation(
  db: Store,
  id: string,
  userId?: string,
  now = Date.now(),
) {
  const [invite] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.id, id));
  if (!invite || invite.status !== "pending" || invite.expiresAt <= now)
    throw new AppError(
      "This invitation has expired or is no longer available.",
      410,
    );
  if (userId && invite.claimedUserId !== userId)
    throw new AppError("This invitation belongs to another account.", 403);
  return invite;
}
async function upcoming(db: Store, outgoingId: string | null, now: number) {
  return outgoingId
    ? db
        .select()
        .from(interviews)
        .where(
          and(
            eq(interviews.memberId, outgoingId),
            eq(interviews.status, "confirmed"),
            gt(interviews.start, now),
          ),
        )
    : [];
}
const reviewVersion = (bookings: Awaited<ReturnType<typeof upcoming>>) =>
  createHash("sha256")
    .update(
      JSON.stringify(
        bookings
          .map((i) => [i.id, i.start, i.end, i.firstName, i.lastName])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      ),
    )
    .digest("hex");
async function finishHandoff(
  tx: Store,
  id: string,
  userId: string,
  data: { selectedIds: string[]; reviewVersion: string },
  now: number,
) {
  const invite = await invitation(tx, id, userId, now);
  if (!invite.draft)
    throw new AppError("Save your availability before finishing onboarding.");
  const [incoming] = await tx.select().from(user).where(eq(user.id, userId));
  if (!incoming || incoming.email !== invite.email)
    throw new AppError("Invitation account does not match.", 403);
  const [current] = await tx
    .select()
    .from(members)
    .where(
      and(eq(members.sortOrder, invite.position), eq(members.active, true)),
    );
  if ((current?.id || null) !== invite.outgoingId)
    throw new AppError(
      "This position has changed. Ask the administrator for a new invitation.",
      409,
    );
  const bookings = await upcoming(tx, invite.outgoingId, now);
  if (reviewVersion(bookings) !== data.reviewVersion)
    throw new AppError(
      "The interview list changed. Review the updated list before completing onboarding.",
      409,
    );
  const known = new Set(bookings.map((i) => i.id));
  if (data.selectedIds.some((id) => !known.has(id)))
    throw new AppError("Choose only interviews in the current review.");
  const draft = scheduleInput.parse(JSON.parse(invite.draft));
  const [previous] = await tx
    .select()
    .from(members)
    .where(eq(members.email, invite.email));
  const memberId = previous?.id || randomUUID();
  if (previous) {
    const existingBookings = await tx
      .select()
      .from(interviews)
      .where(
        and(
          eq(interviews.memberId, previous.id),
          eq(interviews.status, "confirmed"),
        ),
      );
    if (
      bookings.some(
        (i) =>
          data.selectedIds.includes(i.id) &&
          existingBookings.some((other) => overlaps(i, other)),
      )
    )
      throw new AppError(
        "A selected interview overlaps one of your existing interviews. Choose a different set to adopt.",
        409,
      );
  }

  if (current) {
    await tx
      .update(members)
      .set({ active: false })
      .where(eq(members.id, current.id));
    const outgoingUsers = await tx
      .select()
      .from(user)
      .where(eq(user.email, current.email));
    if (outgoingUsers[0])
      await tx.delete(session).where(eq(session.userId, outgoingUsers[0].id));
  }
  const values = {
    name: incoming.name,
    email: invite.email,
    title: positionTitle(invite.position),
    sortOrder: invite.position,
    duration: draft.duration,
    active: true,
  };
  if (previous)
    await tx.update(members).set(values).where(eq(members.id, memberId));
  else await tx.insert(members).values({ id: memberId, ...values });
  await tx.delete(availability).where(eq(availability.memberId, memberId));
  await tx.delete(exceptions).where(eq(exceptions.memberId, memberId));
  if (draft.windows.length)
    await tx
      .insert(availability)
      .values(draft.windows.map((w) => ({ ...w, id: randomUUID(), memberId })));
  if (draft.dates.length)
    await tx.insert(exceptions).values(
      [...new Set(draft.dates)].map((date) => ({
        id: randomUUID(),
        memberId,
        date,
      })),
    );
  const selected = new Set(data.selectedIds);
  let canceled = 0;
  for (const booking of bookings) {
    if (selected.has(booking.id))
      await tx
        .update(interviews)
        .set({
          memberId,
          hostName: incoming.name,
          hostTitle: values.title,
          approvedOutsideAvailability: true,
        })
        .where(eq(interviews.id, booking.id));
    else {
      await tx
        .update(interviews)
        .set({ status: "canceled" })
        .where(eq(interviews.id, booking.id));
      await tx.insert(cancellationNotices).values({
        id: randomUUID(),
        memberId,
        interviewId: booking.id,
        createdAt: now,
      });
      canceled++;
    }
  }
  await tx
    .update(invitations)
    .set({ status: "completed" })
    .where(eq(invitations.id, id));
  await tx
    .update(invitations)
    .set({ status: "revoked" })
    .where(
      and(
        eq(invitations.position, invite.position),
        eq(invitations.status, "pending"),
      ),
    );
  return { adopted: selected.size, canceled };
}

export function createTransitionService(db: Database) {
  return {
    async create(input: unknown, now = Date.now()) {
      const data = createInput.parse(input);
      if (isAdminEmail(data.email))
        throw new AppError(
          "Administrator accounts cannot occupy presidency positions.",
        );
      const token = randomBytes(32).toString("base64url");
      const result = await db.transaction(async (tx) => {
        const [outgoing] = await tx
          .select()
          .from(members)
          .where(
            and(eq(members.sortOrder, data.position), eq(members.active, true)),
          );
        if (outgoing?.email === data.email)
          throw new AppError("This person already serves in that position.");
        await tx
          .update(invitations)
          .set({ status: "revoked" })
          .where(
            and(
              eq(invitations.position, data.position),
              eq(invitations.status, "pending"),
            ),
          );
        const record = {
          id: randomUUID(),
          ...data,
          tokenHash: tokenHash(token),
          outgoingId: outgoing?.id || null,
          createdAt: now,
          expiresAt: now + 7 * 86400000,
          status: "pending" as const,
        };
        await tx.insert(invitations).values(record);
        return record;
      });
      return { id: result.id, token, expiresAt: result.expiresAt };
    },
    async revoke(id: string) {
      await db
        .update(invitations)
        .set({ status: "revoked" })
        .where(and(eq(invitations.id, id), eq(invitations.status, "pending")));
    },
    async preview(token: string, now = Date.now()) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(token))
        throw new AppError("Invitation not found.", 404);
      const [found] = await db
        .select()
        .from(invitations)
        .where(eq(invitations.tokenHash, tokenHash(token)));
      const invite = await invitation(db, found?.id || "", undefined, now);
      const [existing] = await db
        .select()
        .from(user)
        .where(eq(user.email, invite.email));
      return {
        id: invite.id,
        email: invite.email,
        position: invite.position,
        expiresAt: invite.expiresAt,
        existingAccount: !!existing,
      };
    },
    async claim(
      token: string,
      input: unknown,
      identity: { id: string; email: string } | null,
      now = Date.now(),
    ) {
      const preview = await this.preview(token, now);
      const [existing] = await db
        .select()
        .from(user)
        .where(eq(user.email, preview.email));
      if (existing && identity?.id !== existing.id)
        throw new AppError(
          "Sign in to your existing account to accept this invitation.",
          401,
        );
      const credentials = existing
        ? null
        : passwordAccountInput.parse({
            ...z
              .object({
                name: z.string(),
                username: z.string(),
                password: z.string(),
              })
              .parse(input),
            email: preview.email,
          });
      const password = credentials
        ? await hashPassword(credentials.password)
        : null;
      return db.transaction(async (tx) => {
        const invite = await invitation(tx, preview.id, undefined, now);
        if (invite.claimedUserId && invite.claimedUserId !== identity?.id)
          throw new AppError(
            "This invitation has already been accepted. Sign in to continue.",
            409,
          );
        const id = existing?.id || randomUUID();
        if (credentials) {
          if (
            (
              await tx
                .select()
                .from(user)
                .where(eq(user.username, credentials.username))
            ).length
          )
            throw new AppError("That username is already in use.", 409);
          const date = new Date(now);
          await tx.insert(user).values({
            id,
            name: credentials.name,
            email: invite.email,
            emailVerified: true,
            username: credentials.username,
            displayUsername: credentials.username,
            createdAt: date,
            updatedAt: date,
          });
          await tx.insert(account).values({
            id: randomUUID(),
            accountId: id,
            userId: id,
            providerId: "credential",
            password,
            createdAt: date,
            updatedAt: date,
          });
        }
        await tx
          .update(invitations)
          .set({ claimedUserId: id })
          .where(eq(invitations.id, invite.id));
        return { id: invite.id };
      });
    },
    async onboarding(id: string, userId: string, now = Date.now()) {
      const invite = await invitation(db, id, userId, now);
      const bookings = await upcoming(db, invite.outgoingId, now);
      return {
        id: invite.id,
        position: invite.position,
        email: invite.email,
        draft: invite.draft ? JSON.parse(invite.draft) : null,
        reviewVersion: reviewVersion(bookings),
        interviews: bookings.map((i) => ({
          id: i.id,
          firstName: i.firstName,
          lastName: i.lastName,
          start: i.start,
          end: i.end,
        })),
      };
    },
    async saveDraft(
      id: string,
      userId: string,
      input: unknown,
      now = Date.now(),
    ) {
      const data = scheduleInput.parse(input);
      await db.transaction(async (tx) => {
        await invitation(tx, id, userId, now);
        await tx
          .update(invitations)
          .set({ draft: JSON.stringify(data) })
          .where(eq(invitations.id, id));
      });
      return { conflicts: 0 };
    },
    async saveSchedule(
      id: string,
      userId: string,
      input: unknown,
      now = Date.now(),
    ) {
      const data = scheduleInput.parse(input);
      return db.transaction(async (tx) => {
        const invite = await invitation(tx, id, userId, now);
        await tx
          .update(invitations)
          .set({ draft: JSON.stringify(data) })
          .where(eq(invitations.id, id));
        if ((await upcoming(tx, invite.outgoingId, now)).length)
          return { conflicts: 0, completed: false };
        await finishHandoff(
          tx,
          id,
          userId,
          { selectedIds: [], reviewVersion: reviewVersion([]) },
          now,
        );
        return { conflicts: 0, completed: true };
      });
    },
    async completeIfEmpty(id: string, userId: string, now = Date.now()) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(invitations)
          .where(eq(invitations.id, id));
        if (
          existing?.status === "completed" &&
          existing.claimedUserId === userId
        )
          return { completed: true };
        const invite = await invitation(tx, id, userId, now);
        if (!invite.draft)
          throw new AppError(
            "Save your availability before finishing onboarding.",
          );
        if ((await upcoming(tx, invite.outgoingId, now)).length)
          return { completed: false };
        await finishHandoff(
          tx,
          id,
          userId,
          { selectedIds: [], reviewVersion: reviewVersion([]) },
          now,
        );
        return { completed: true };
      });
    },
    async finish(id: string, userId: string, input: unknown, now = Date.now()) {
      const data = z
        .object({
          selectedIds: z.array(z.string()).max(10000),
          reviewVersion: z.string(),
        })
        .parse(input);
      return db.transaction((tx) => finishHandoff(tx, id, userId, data, now));
    },
  };
}
export type OnboardingData = Awaited<
  ReturnType<ReturnType<typeof createTransitionService>["onboarding"]>
>;
