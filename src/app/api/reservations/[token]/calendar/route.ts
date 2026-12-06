import { getDb } from "@/db";
import { createSchedulingService } from "@/lib/service";
import { calendarEvent } from "@/lib/calendar";
import { endpoint } from "@/lib/http";
import { AppError } from "@/lib/errors";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  return endpoint(async () => {
    const { token } = await context.params;
    const service = createSchedulingService(getDb());
    const booking = await service.reservation(token);
    if (booking.status === "canceled")
      throw new AppError("This interview has been canceled.", 410);
    const snapshot = await service.snapshot();
    const origin = process.env.BETTER_AUTH_URL || new URL(request.url).origin;
    const content = calendarEvent(
      booking,
      booking.hostName ||
        snapshot.members.find((m) => m.id === booking.memberId)!.name,
      `${origin}/reservation/${token}`,
      process.env.CHURCH_LOCATION || "Church meetinghouse",
    );
    return new Response(content, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="interview.ics"',
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  });
}
