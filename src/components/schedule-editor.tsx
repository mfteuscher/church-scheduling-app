"use client";
import { type ReactNode, useId, useState } from "react";
import { Plus, Trash2, Save } from "lucide-react";
import type { Availability, AvailabilityException, Member } from "@/db/schema";
import { requestJson, messageFor } from "@/lib/client";
import { localDate } from "@/lib/time";
import {
  groupSchedule,
  rangeSummary,
  scheduleWindows,
  WEEKDAYS,
} from "@/lib/schedule-form";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { TimePicker } from "@/components/ui/time-picker";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { ErrorMessage } from "./feedback";
export function ScheduleEditor({
  member,
  memberSelector,
  availability,
  exceptions,
  onSaved,
  onSubmitSchedule,
  submitLabel,
}: {
  member: Member;
  memberSelector?: ReactNode;
  availability: Availability[];
  exceptions: AvailabilityException[];
  onSaved: () => void;
  submitLabel?: string;
  onSubmitSchedule?: (payload: {
    memberId: string;
    duration: number;
    windows: { weekday: number; startMinute: number; endMinute: number }[];
    dates: string[];
  }) => Promise<{ conflicts: number }>;
}) {
  const prefix = useId();
  const [duration, setDuration] = useState(String(member.duration));
  const [days, setDays] = useState(() => groupSchedule(availability));
  const [expanded, setExpanded] = useState<string[]>(() => [
    String(days.find((d) => d.ranges.length)?.weekday ?? days[0].weekday),
  ]);
  const [dates, setDates] = useState(exceptions.map((e) => e.date).sort());
  const [date, setDate] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [invalidDay, setInvalidDay] = useState<number | null>(null);
  const today = localDate(),
    totalRanges = days.reduce((total, day) => total + day.ranges.length, 0);
  function changed() {
    setError("");
    setSuccess("");
    setInvalidDay(null);
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        setSuccess("");
        setInvalidDay(null);
        try {
          if (
            !Number.isInteger(Number(duration)) ||
            Number(duration) < 10 ||
            Number(duration) > 180
          )
            throw new Error(
              "Choose an interview length between 10 and 180 minutes.",
            );
          const payload = {
            memberId: member.id,
            duration: Number(duration),
            windows: scheduleWindows(days),
            dates,
          };
          const result = onSubmitSchedule
            ? await onSubmitSchedule(payload)
            : await requestJson<{ conflicts: number }>("/api/staff", {
                method: "PATCH",
                body: JSON.stringify({ resource: "schedule", payload }),
              });
          setSuccess(
            result.conflicts
              ? `Availability saved. ${result.conflicts} existing interview${result.conflicts === 1 ? "" : "s"} need attention.`
              : "Availability saved.",
          );
          onSaved();
        } catch (e) {
          const message = messageFor(e);
          setError(message);
          const day = WEEKDAYS.find((d) => message.includes(d.label));
          if (day) {
            setInvalidDay(day.value);
            setExpanded([String(day.value)]);
          }
        } finally {
          setPending(false);
        }
      }}
    >
      {memberSelector && (
        <div className="flex items-end justify-between gap-3">
          {memberSelector}
          <Button type="submit" disabled={pending} className="h-11 max-sm:px-3">
            <Save data-icon="inline-start" />
            {pending ? (
              "Saving…"
            ) : (
              <span>
                Save<span className="max-sm:sr-only"> availability</span>
              </span>
            )}
          </Button>
        </div>
      )}
      {error && <ErrorMessage message={error} />}
      {success && (
        <Alert>
          <AlertTitle>Schedule updated</AlertTitle>
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}
      <Card className="[--card-spacing:--spacing(6)]">
        <CardHeader className="max-sm:px-4">
          <CardTitle>Weekly availability</CardTitle>
          <CardDescription>
            Select a day, then add its time ranges. Repeats each week in
            Mountain Time.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6 max-sm:px-4">
          <Field className="max-w-xs">
            <FieldLabel htmlFor={`${prefix}-duration`}>
              Interview length (minutes)
            </FieldLabel>
            <Input
              id={`${prefix}-duration`}
              type="number"
              min={10}
              max={180}
              required
              value={duration}
              onChange={(event) => {
                setDuration(event.target.value);
                changed();
              }}
            />
            <p className="text-xs text-muted-foreground">
              Existing interviews keep their booked length.
            </p>
          </Field>
          <Accordion
            value={expanded}
            onValueChange={setExpanded}
            className="max-w-none overflow-hidden rounded-xl border border-border"
          >
            {days.map((day) => {
              const label = WEEKDAYS.find(
                (d) => d.value === day.weekday,
              )!.label;
              return (
                <AccordionItem key={day.weekday} value={String(day.weekday)}>
                  <AccordionTrigger
                    type="button"
                    variant="schedule"
                    aria-label={`${label}, ${rangeSummary(day.ranges)}`}
                  >
                    <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
                      <span>{label}</span>
                      <span className="order-3 col-span-2 min-w-0 truncate text-xs font-normal text-muted-foreground sm:order-none sm:col-span-1 sm:text-sm">
                        {rangeSummary(day.ranges)}
                      </span>
                      {day.ranges.length > 0 && (
                        <Badge variant="outline">
                          {day.ranges.length}{" "}
                          {day.ranges.length === 1 ? "range" : "ranges"}
                        </Badge>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="border-t border-border px-2 py-5 min-[375px]:px-4 sm:px-6">
                    <div className="flex flex-col gap-5">
                      {day.ranges.length === 0 ? (
                        <Empty className="p-3">
                          <EmptyHeader>
                            <EmptyTitle>No time ranges</EmptyTitle>
                            <EmptyDescription>
                              Add a range to offer interviews on {label}.
                            </EmptyDescription>
                          </EmptyHeader>
                        </Empty>
                      ) : (
                        day.ranges.map((range, index) => (
                          <FieldGroup
                            key={range.key}
                            className="@container grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 sm:gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]"
                          >
                            <Field
                              className="min-w-0"
                              data-invalid={
                                invalidDay === day.weekday || undefined
                              }
                            >
                              <FieldLabel
                                htmlFor={`${prefix}-${range.key}-start`}
                              >
                                From
                              </FieldLabel>
                              <TimePicker
                                field="start"
                                id={`${prefix}-${range.key}-start`}
                                label={`${label} range ${index + 1} start`}
                                invalid={invalidDay === day.weekday}
                                value={range.start}
                                onValueChange={(start) => {
                                  changed();
                                  setDays((current) =>
                                    current.map((d) =>
                                      d.weekday === day.weekday
                                        ? {
                                            ...d,
                                            ranges: d.ranges.map((r) =>
                                              r.key === range.key
                                                ? { ...r, start }
                                                : r,
                                            ),
                                          }
                                        : d,
                                    ),
                                  );
                                }}
                              />
                            </Field>
                            <span
                              className="hidden pb-3 text-muted-foreground sm:block"
                              aria-hidden="true"
                            >
                              –
                            </span>
                            <Field
                              className="min-w-0"
                              data-invalid={
                                invalidDay === day.weekday || undefined
                              }
                            >
                              <FieldLabel
                                htmlFor={`${prefix}-${range.key}-end`}
                              >
                                Until
                              </FieldLabel>
                              <TimePicker
                                field="end"
                                id={`${prefix}-${range.key}-end`}
                                label={`${label} range ${index + 1} end`}
                                invalid={invalidDay === day.weekday}
                                value={range.end}
                                onValueChange={(end) => {
                                  changed();
                                  setDays((current) =>
                                    current.map((d) =>
                                      d.weekday === day.weekday
                                        ? {
                                            ...d,
                                            ranges: d.ranges.map((r) =>
                                              r.key === range.key
                                                ? { ...r, end }
                                                : r,
                                            ),
                                          }
                                        : d,
                                    ),
                                  );
                                }}
                              />
                            </Field>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-lg"
                              className="max-sm:size-11"
                              aria-label={`Remove ${label} range ${index + 1}`}
                              onClick={() => {
                                changed();
                                setDays((current) =>
                                  current.map((d) =>
                                    d.weekday === day.weekday
                                      ? {
                                          ...d,
                                          ranges: d.ranges.filter(
                                            (r) => r.key !== range.key,
                                          ),
                                        }
                                      : d,
                                  ),
                                );
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </FieldGroup>
                        ))
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className="self-start"
                        disabled={totalRanges >= 28}
                        onClick={() => {
                          changed();
                          setDays((current) =>
                            current.map((d) =>
                              d.weekday === day.weekday
                                ? {
                                    ...d,
                                    ranges: [
                                      ...d.ranges,
                                      {
                                        key: crypto.randomUUID(),
                                        start: "",
                                        end: "",
                                      },
                                    ],
                                  }
                                : d,
                            ),
                          );
                        }}
                      >
                        <Plus data-icon="inline-start" />
                        Add time range
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </CardContent>
      </Card>
      <Card className="[--card-spacing:--spacing(6)]">
        <CardHeader className="max-sm:px-4">
          <CardTitle>Days off</CardTitle>
          <CardDescription>
            Close a specific date without changing the weekly schedule. Existing
            interviews will be flagged.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 max-sm:px-4">
          <FieldGroup className="flex-row items-end">
            <Field className="min-w-0">
              <FieldLabel htmlFor={`${prefix}-exception`}>
                Unavailable date
              </FieldLabel>
              <DatePicker
                id={`${prefix}-exception`}
                label="Unavailable date"
                min={today}
                today={today}
                value={date}
                unavailable={dates}
                onValueChange={setDate}
              />
            </Field>
            <Button
              variant="outline"
              type="button"
              className="h-11 shrink-0"
              disabled={!date || dates.includes(date)}
              onClick={() => {
                changed();
                setDates([...dates, date].sort());
                setDate("");
              }}
            >
              <Plus data-icon="inline-start" />
              Add
            </Button>
          </FieldGroup>
          <div className="flex flex-wrap gap-2">
            {dates
              .filter((d) => d >= today)
              .map((d) => (
                <Badge key={d} variant="secondary">
                  <span>{d}</span>
                  <button
                    type="button"
                    className="ml-1 flex size-6 items-center justify-center rounded-full focus-visible:outline-2"
                    aria-label={`Remove day off ${d}`}
                    onClick={() => {
                      changed();
                      setDates(dates.filter((value) => value !== d));
                    }}
                  >
                    ×
                  </button>
                </Badge>
              ))}
          </div>
        </CardContent>
        {!memberSelector && (
          <CardFooter className="max-sm:px-4">
            <Button type="submit" disabled={pending}>
              <Save data-icon="inline-start" />
              {pending
                ? "Saving…"
                : submitLabel ||
                  (onSubmitSchedule
                    ? "Save and review interviews"
                    : "Save availability")}
            </Button>
          </CardFooter>
        )}
      </Card>
    </form>
  );
}
