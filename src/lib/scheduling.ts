import type {
  Availability,
  AvailabilityException,
  Interview,
  Member,
} from "@/db/schema";
import {
  bookingLimit,
  localDate,
  localInstant,
  MINUTE,
  overlaps,
  weekday,
} from "./time";
export interface Snapshot {
  members: Member[];
  availability: Availability[];
  exceptions: AvailabilityException[];
  interviews: Interview[];
}
export interface Slot {
  memberId: string;
  start: number;
  end: number;
}
export function isWithinAvailability(
  snapshot: Snapshot,
  interview: Pick<Interview, "memberId" | "start" | "end"> & {
    approvedOutsideAvailability?: boolean;
  },
) {
  if (interview.approvedOutsideAvailability) return true;
  const date = localDate(interview.start);
  if (
    snapshot.exceptions.some(
      (e) => e.memberId === interview.memberId && e.date === date,
    )
  )
    return false;
  return snapshot.availability.some((a) => {
    if (a.memberId !== interview.memberId || a.weekday !== weekday(date))
      return false;
    const start = localInstant(date, a.startMinute),
      end = localInstant(date, a.endMinute);
    return (
      start !== null &&
      end !== null &&
      interview.start >= start &&
      interview.end <= end
    );
  });
}
export function slotsForDate(
  snapshot: Snapshot,
  date: string,
  now: number,
  ignoreId?: string,
): Slot[] {
  const slots = new Map<string, Slot>();
  const latest = bookingLimit(now);
  for (const member of snapshot.members) {
    if (!member.active) continue;
    if (
      snapshot.exceptions.some(
        (e) => e.memberId === member.id && e.date === date,
      )
    )
      continue;
    for (const hours of snapshot.availability.filter(
      (a) => a.memberId === member.id && a.weekday === weekday(date),
    )) {
      const endBoundary = localInstant(date, hours.endMinute);
      if (endBoundary === null) continue;
      for (
        let minute = hours.startMinute;
        minute + member.duration <= hours.endMinute;
        minute += member.duration
      ) {
        const start = localInstant(date, minute);
        if (start === null || start <= now || start > latest) continue;
        const slot = {
          memberId: member.id,
          start,
          end: start + member.duration * MINUTE,
        };
        if (slot.end > endBoundary || !isWithinAvailability(snapshot, slot))
          continue;
        if (
          snapshot.interviews.some(
            (i) =>
              i.id !== ignoreId &&
              i.status === "confirmed" &&
              i.memberId === member.id &&
              overlaps(i, slot),
          )
        )
          continue;
        slots.set(`${member.id}:${start}`, slot);
      }
    }
  }
  return [...slots.values()].sort(
    (a, b) => a.start - b.start || a.memberId.localeCompare(b.memberId),
  );
}
export function assignMember(
  snapshot: Snapshot,
  eligible: Slot[],
  ignoreId?: string,
) {
  if (!eligible.length) return undefined;
  const day = localDate(eligible[0].start);
  const counts = new Map(
    snapshot.members.map((m) => [
      m.id,
      snapshot.interviews.filter(
        (i) =>
          i.id !== ignoreId &&
          i.status === "confirmed" &&
          i.memberId === m.id &&
          localDate(i.start) === day,
      ).length,
    ]),
  );
  const occupied = eligible.filter((s) => counts.get(s.memberId)! > 0);
  return [...(occupied.length ? occupied : eligible)].sort(
    (a, b) =>
      counts.get(a.memberId)! - counts.get(b.memberId)! ||
      snapshot.members.find((m) => m.id === a.memberId)!.sortOrder -
        snapshot.members.find((m) => m.id === b.memberId)!.sortOrder ||
      a.memberId.localeCompare(b.memberId),
  )[0];
}
