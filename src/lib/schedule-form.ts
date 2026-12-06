/** Weekly editor values stay grouped in the UI and flatten only at the save boundary. */
export const WEEKDAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
] as const;
export type ScheduleRange = { key: string; start: string; end: string };
export type ScheduleDay = { weekday: number; ranges: ScheduleRange[] };
export const timeValue = (minute: number) =>
  minute === 1440
    ? "00:00"
    : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
function minute(value: string) {
  const [hour, minutes] = value.split(":").map(Number);
  return hour * 60 + minutes;
}
export function groupSchedule(
  windows: {
    id: string;
    weekday: number;
    startMinute: number;
    endMinute: number;
  }[],
): ScheduleDay[] {
  return WEEKDAYS.map((day) => ({
    weekday: day.value,
    ranges: windows
      .filter((w) => w.weekday === day.value)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((w) => ({
        key: w.id,
        start: timeValue(w.startMinute),
        end: timeValue(w.endMinute),
      })),
  }));
}
export function scheduleWindows(days: ScheduleDay[]) {
  const result: { weekday: number; startMinute: number; endMinute: number }[] =
    [];
  for (const day of days) {
    const label = WEEKDAYS.find((d) => d.value === day.weekday)!.label;
    const ranges = day.ranges
      .map((r) => ({
        startMinute: minute(r.start),
        endMinute: r.end === "00:00" ? 1440 : minute(r.end),
      }))
      .sort((a, b) => a.startMinute - b.startMinute);
    if (
      ranges.some(
        (r) => !Number.isFinite(r.startMinute) || !Number.isFinite(r.endMinute),
      )
    )
      throw new Error(`Enter a start and end time for every ${label} range.`);
    if (ranges.some((r) => r.endMinute <= r.startMinute))
      throw new Error(
        `${label} ranges must end after they start. Use another day for overnight availability.`,
      );
    if (ranges.some((r, i) => i > 0 && r.startMinute < ranges[i - 1].endMinute))
      throw new Error(
        `${label} time ranges overlap. Adjust or remove an overlapping range.`,
      );
    result.push(...ranges.map((r) => ({ ...r, weekday: day.weekday })));
  }
  if (result.length > 28)
    throw new Error("Use no more than 28 time ranges across the week.");
  return result;
}
export function rangeSummary(ranges: ScheduleRange[]) {
  if (!ranges.length) return "Unavailable";
  const display = (value: string) => {
    if (!value) return "—";
    const [h, m] = value.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };
  return ranges
    .map(
      (r) =>
        `${display(r.start)}–${r.end === "00:00" ? "midnight" : display(r.end)}`,
    )
    .join(" · ");
}
