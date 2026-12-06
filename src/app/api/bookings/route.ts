import { getDb } from "@/db";
import { createSchedulingService } from "@/lib/service";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return endpoint(async () => {
    sameOrigin(request);
    const result = await createSchedulingService(getDb()).book(
      await body(request),
    );
    return json({ token: result.token }, 201);
  });
}
