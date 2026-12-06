import { getDb } from "@/db";
import { createTransitionService } from "@/lib/transitions";
import { authenticatedUser } from "@/lib/staff";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  return endpoint(async () => {
    sameOrigin(request);
    return json(
      await createTransitionService(getDb()).claim(
        (await params).token,
        await body(request),
        await authenticatedUser(),
      ),
    );
  });
}
