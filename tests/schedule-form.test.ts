import { expect, it } from "vitest";
import { groupSchedule, scheduleWindows } from "../src/lib/schedule-form";
it("groups unsorted ranges under Sunday-first weekdays while keeping Sunday separate", () => {
  const days = groupSchedule([
    { id: "pm", weekday: 1, startMinute: 1080, endMinute: 1200 },
    { id: "sun", weekday: 0, startMinute: 540, endMinute: 630 },
    { id: "am", weekday: 1, startMinute: 480, endMinute: 540 },
  ]);
  expect(days.map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(days[1].ranges.map((r) => r.start)).toEqual(["08:00", "18:00"]);
  expect(days[2].ranges).toEqual([]);
  expect(days[0].ranges[0].key).toBe("sun");
});
it("round-trips multiple ranges, unavailable days, and a range ending at midnight", () => {
  const windows = [
    { id: "a", weekday: 1, startMinute: 480, endMinute: 540 },
    { id: "b", weekday: 1, startMinute: 1080, endMinute: 1200 },
    { id: "c", weekday: 6, startMinute: 1380, endMinute: 1440 },
  ];
  expect(scheduleWindows(groupSchedule(windows))).toEqual(
    windows.map(({ weekday, startMinute, endMinute }) => ({
      weekday,
      startMinute,
      endMinute,
    })),
  );
});
it("allows adjacent ranges but rejects overlap within the same day", () => {
  const days = groupSchedule([
    { id: "a", weekday: 1, startMinute: 480, endMinute: 540 },
    { id: "b", weekday: 1, startMinute: 540, endMinute: 600 },
  ]);
  expect(scheduleWindows(days)).toHaveLength(2);
  days[1].ranges[1].start = "08:30";
  expect(() => scheduleWindows(days)).toThrow("Monday time ranges overlap");
});
it("allows identical hours on different weekdays", () => {
  expect(
    scheduleWindows(
      groupSchedule([
        { id: "a", weekday: 1, startMinute: 480, endMinute: 540 },
        { id: "b", weekday: 2, startMinute: 480, endMinute: 540 },
      ]),
    ),
  ).toHaveLength(2);
});
it("reports the correct day for incomplete or overnight ranges even when it is collapsed", () => {
  const days = groupSchedule([]);
  days[3].ranges.push({ key: "a", start: "", end: "" });
  expect(() => scheduleWindows(days)).toThrow("Wednesday");
  days[3].ranges[0] = { key: "a", start: "23:00", end: "01:00" };
  expect(() => scheduleWindows(days)).toThrow("end after they start");
});
it("removes only the selected day when its last range is deleted", () => {
  const days = groupSchedule([
    { id: "a", weekday: 1, startMinute: 480, endMinute: 540 },
    { id: "b", weekday: 2, startMinute: 480, endMinute: 540 },
  ]);
  days[1].ranges = [];
  expect(scheduleWindows(days)).toEqual([
    { weekday: 2, startMinute: 480, endMinute: 540 },
  ]);
});
