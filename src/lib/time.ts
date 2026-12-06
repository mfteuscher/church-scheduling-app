import { Temporal } from "@js-temporal/polyfill";
export const TIME_ZONE = "America/Denver";
export const MINUTE = 60_000;
export function localDate(ms = Date.now()) {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(TIME_ZONE)
    .toPlainDate()
    .toString();
}
export function addDays(date: string, days: number) {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}
export function weekday(date: string) {
  return Temporal.PlainDate.from(date).dayOfWeek % 7;
}
export function localInstant(date: string, minute: number): number | null {
  const day = Temporal.PlainDate.from(date).add({
    days: Math.floor(minute / 1440),
  });
  const minutes = minute % 1440;
  try {
    const value = day.toZonedDateTime({
      timeZone: TIME_ZONE,
      plainTime: { hour: Math.floor(minutes / 60), minute: minutes % 60 },
    });
    // Spring-forward wall times do not exist. Never silently move an opening.
    if (value.hour * 60 + value.minute !== minutes) return null;
    return value.epochMilliseconds;
  } catch {
    return null;
  }
}
export function bookingLimit(now: number) {
  return Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(TIME_ZONE)
    .add({ days: 60 }).epochMilliseconds;
}
export function formatTime(ms: number) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(ms);
}
export function formatDate(ms: number) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(ms);
}
export function dateLabel(date: string) {
  return formatDate(localInstant(date, 12 * 60)!);
}
export function overlaps(
  a: { start: number; end: number },
  b: { start: number; end: number },
) {
  return a.start < b.end && a.end > b.start;
}

export function currentTime() {
  return Date.now();
}
