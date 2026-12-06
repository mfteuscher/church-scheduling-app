import { z } from "zod";
import { getDb } from "@/db";
import { createTransitionService } from "@/lib/transitions";
import { authenticatedUser } from "@/lib/staff";
import { AppError } from "@/lib/errors";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return endpoint(async () => {
    const identity = await authenticatedUser();
    if (!identity) throw new AppError("Sign in to continue onboarding.", 401);
    return json(
      await createTransitionService(getDb()).onboarding(
        (await params).id,
        identity.id,
      ),
    );
  });
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return endpoint(async () => {
    sameOrigin(request);
    const identity = await authenticatedUser();
    if (!identity) throw new AppError("Sign in to continue onboarding.", 401);
    const data = z
      .object({
        action: z.enum(["schedule", "finish", "completeIfEmpty"]),
        payload: z.unknown(),
      })
      .parse(await body(request));
    const id = (await params).id,
      service = createTransitionService(getDb());
    return json(
      data.action === "schedule"
        ? await service.saveSchedule(id, identity.id, data.payload)
        : data.action === "completeIfEmpty"
          ? await service.completeIfEmpty(id, identity.id)
          : await service.finish(id, identity.id, data.payload),
    );
  });
}
