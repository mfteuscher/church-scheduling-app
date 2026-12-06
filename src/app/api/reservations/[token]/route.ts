import { getDb } from "@/db";
import { createSchedulingService } from "@/lib/service";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  return endpoint(async () => {
    sameOrigin(request);
    const { token } = await context.params;
    await createSchedulingService(getDb()).edit({ token }, await body(request));
    return json({ ok: true });
  });
}
