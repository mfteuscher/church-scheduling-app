import { z } from "zod";
import { databaseEnabled, getDb } from "@/db";
import { createSchedulingService } from "@/lib/service";
import { assignMember, slotsForDate } from "@/lib/scheduling";
import { addDays, localDate } from "@/lib/time";
import { requireStaff } from "@/lib/staff";
import { findReservation } from "@/lib/service";
import { endpoint, json } from "@/lib/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(async () => {
    if (!databaseEnabled() || !process.env.TURSO_DATABASE_URL)
      return json({ members: [], days: [], slots: [] });
    const search = new URL(request.url).searchParams;
    const date = search.get("date");
    if (date) z.iso.date().parse(date);
    const memberId = search.get("memberId") || "";
    const snapshot =
      await createSchedulingService(getDb()).availabilitySnapshot();
    let ignoreId: string | undefined;
    if (search.get("token"))
      ignoreId = (await findReservation(getDb(), search.get("token")!)).id;
    else if (search.get("interviewId")) {
      await requireStaff();
      ignoreId = search.get("interviewId")!;
    }
    const now = Date.now(),
      today = localDate(now);
    const filter = (day: string) =>
      slotsForDate(snapshot, day, now, ignoreId).filter(
        (s) => !memberId || s.memberId === memberId,
      );
    const days = Array.from({ length: 61 }, (_, i) => addDays(today, i)).filter(
      (day) => filter(day).length > 0,
    );
    const day = date || days[0];
    const raw = day ? filter(day) : [];
    const slots = [...new Set(raw.map((s) => s.start))].map((start) =>
      assignMember(
        snapshot,
        raw.filter((s) => s.start === start),
        ignoreId,
      )!,
    );
    return json({
      members: snapshot.members.map((m) => ({
        id: m.id,
        name: m.name,
        title: m.title,
        duration: m.duration,
      })),
      days,
      slots,
    });
  });
}
