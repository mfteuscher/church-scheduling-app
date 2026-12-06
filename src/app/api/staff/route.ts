import { z } from "zod";
import { getDb } from "@/db";
import { provisionPasswordAccount } from "@/lib/password-accounts";
import {
  cancellationNotices,
  interviews,
  invitations,
  members,
} from "@/db/schema";
import { and, eq, gt, isNull } from "drizzle-orm";
import { createTransitionService } from "@/lib/transitions";
import { requireStaff } from "@/lib/staff";
import { createSchedulingService } from "@/lib/service";
import { isWithinAvailability } from "@/lib/scheduling";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
import { AppError } from "@/lib/errors";
export const runtime = "nodejs";
export async function GET() {
  return endpoint(async () => {
    const staff = await requireStaff();
    const snapshot = await createSchedulingService(getDb()).snapshot();
    return json({
      now: Date.now(),
      staff,
      members: snapshot.members,
      invitations:
        staff.role === "admin"
          ? await getDb()
              .select({
                id: invitations.id,
                position: invitations.position,
                email: invitations.email,
                expiresAt: invitations.expiresAt,
                status: invitations.status,
              })
              .from(invitations)
              .where(
                and(
                  eq(invitations.status, "pending"),
                  gt(invitations.expiresAt, Date.now()),
                ),
              )
          : [],
      notices:
        staff.role === "presidency"
          ? await getDb()
              .select({
                id: cancellationNotices.id,
                firstName: interviews.firstName,
                lastName: interviews.lastName,
                start: interviews.start,
                end: interviews.end,
              })
              .from(cancellationNotices)
              .innerJoin(
                interviews,
                eq(interviews.id, cancellationNotices.interviewId),
              )
              .where(isNull(cancellationNotices.contactedAt))
          : [],
      availability: snapshot.availability,
      exceptions: snapshot.exceptions,
      interviews: snapshot.interviews.map((i) => ({
        id: i.id,
        memberId: i.memberId,
        firstName: i.firstName,
        lastName: i.lastName,
        start: i.start,
        end: i.end,
        status: i.status,
        hostName: i.hostName,
        hostTitle: i.hostTitle,
        conflict:
          i.status === "confirmed" && !isWithinAvailability(snapshot, i),
      })),
    });
  });
}
export async function POST(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    await requireStaff();
    const { token } = await createSchedulingService(getDb()).book(
      await body(request),
    );
    return json({ token }, 201);
  });
}
export async function PATCH(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    const staff = await requireStaff();
    const data = z
      .object({
        resource: z.enum([
          "schedule",
          "interview",
          "credentials",
          "invite",
          "revokeInvite",
          "contacted",
        ]),
        payload: z.unknown(),
      })
      .parse(await body(request));
    const service = createSchedulingService(getDb());
    if (data.resource === "schedule")
      return json(await service.saveSchedule(data.payload));
    if (data.resource === "interview") {
      const { id, ...input } = z
        .object({
          id: z.string(),
          action: z.enum(["rename", "reschedule", "cancel"]),
          firstName: z.string().optional(),
          lastName: z.string().optional(),
          start: z.number().optional(),
          end: z.number().optional(),
          memberId: z.string().optional(),
        })
        .parse(data.payload);
      await service.edit({ id }, input, true);
      return json({ ok: true });
    }
    if (data.resource === "contacted") {
      const { id } = z.object({ id: z.string() }).parse(data.payload);
      await getDb()
        .update(cancellationNotices)
        .set({ contactedAt: Date.now() })
        .where(eq(cancellationNotices.id, id));
      return json({ ok: true });
    }
    if (staff.role !== "admin")
      throw new AppError(
        "Only the administrator can change the presidency roster.",
        403,
      );
    const transitions = createTransitionService(getDb());
    if (data.resource === "invite")
      return json(await transitions.create(data.payload));
    if (data.resource === "revokeInvite") {
      await transitions.revoke(
        z.object({ id: z.string() }).parse(data.payload).id,
      );
      return json({ ok: true });
    }
    if (data.resource === "credentials") {
      const input = z
        .object({
          memberId: z.string(),
          username: z.string(),
          password: z.string(),
        })
        .parse(data.payload);
      const [target] = await getDb()
        .select()
        .from(members)
        .where(and(eq(members.id, input.memberId), eq(members.active, true)));
      if (!target) throw new AppError("Save the presidency member first.", 404);
      return json(
        await provisionPasswordAccount(getDb(), {
          ...input,
          email: target.email,
          name: target.name,
        }),
      );
    }
    throw new AppError("Unsupported operation.");
  });
}
