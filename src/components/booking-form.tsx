"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock3,
  LoaderCircle,
  MapPin,
  UserRound,
} from "lucide-react";
import type { PublicMember } from "@/db/schema";
import type { Slot } from "@/lib/scheduling";
import {
  addDays,
  dateLabel,
  formatTime,
  localDate,
  MINUTE,
  TIME_ZONE,
} from "@/lib/time";
import { messageFor, requestJson } from "@/lib/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Separator } from "@/components/ui/separator";
import { ErrorMessage, NoInterviews } from "./feedback";
interface AvailabilityData {
  members: PublicMember[];
  days: string[];
  slots: Slot[];
}
export function BookingForm({
  location,
  edit,
  staffEdit,
  onComplete,
}: {
  location: string;
  edit?: { token: string; firstName: string; lastName: string };
  staffEdit?: { id: string; firstName: string; lastName: string };
  onComplete?: () => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<AvailabilityData>({
    members: [],
    days: [],
    slots: [],
  });
  const [date, setDate] = useState("");
  const [member, setMember] = useState("");
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const today = localDate();
  const editToken = edit?.token,
    editId = staffEdit?.id;
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ memberId: member });
    if (date) params.set("date", date);
    if (editToken) params.set("token", editToken);
    if (editId) params.set("interviewId", editId);
    requestJson<AvailabilityData>(`/api/availability?${params}`, {
      signal: controller.signal,
    })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(messageFor(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, member, revision, editToken, editId]);
  const activeDate = date || data.days[0] || today;
  const slot = data.slots.find((s) => String(s.start) === selected);
  const selectedMember = data.members.find((m) => m.id === slot?.memberId);
  function refresh() {
    setLoading(true);
    setSelected("");
    setRevision((r) => r + 1);
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!slot) return;
    const values = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const payload = {
        firstName: values.get("firstName"),
        lastName: values.get("lastName"),
        start: slot.start,
        end: slot.end,
        ...(member ? { memberId: member } : {}),
      };
      if (edit) {
        await requestJson(`/api/reservations/${edit.token}`, {
          method: "PATCH",
          body: JSON.stringify({ ...payload, action: "reschedule" }),
        });
        onComplete?.();
        router.refresh();
      } else if (staffEdit) {
        await requestJson("/api/staff", {
          method: "PATCH",
          body: JSON.stringify({
            resource: "interview",
            payload: { ...payload, id: staffEdit.id, action: "reschedule" },
          }),
        });
        onComplete?.();
      } else {
        const result = await requestJson<{ token: string }>("/api/bookings", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        router.push(`/reservation/${result.token}?created=1`);
      }
    } catch (e) {
      setError(messageFor(e));
      refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorMessage message={error} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="[--card-spacing:--spacing(6)]">
          <CardHeader>
            <CardTitle>
              <span className="flex items-center gap-3">
                <span className="step-number">1</span>Choose a day & time
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <Field>
              <FieldLabel htmlFor="member">Meet with</FieldLabel>
              <NativeSelect
                id="member"
                className="w-full"
                value={member}
                onChange={(e) => {
                  setMember(e.target.value);
                  setDate("");
                  setSelected("");
                  setError("");
                  setLoading(true);
                }}
              >
                <NativeSelectOption value="">
                  Any available member
                </NativeSelectOption>
                {data.members.map((m) => (
                  <NativeSelectOption key={m.id} value={m.id}>
                    {m.name} · {m.title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Separator />
            <div className="grid gap-6 xl:grid-cols-[auto_minmax(0,1fr)]">
              <div className="flex flex-col items-center gap-3 xl:items-start">
                <Calendar
                  key={`${member}:${data.days[0] || today}`}
                  className="booking-calendar"
                  mode="single"
                  value={activeDate}
                  defaultMonth={activeDate.slice(0, 7)}
                  today={today}
                  timeZone={TIME_ZONE}
                  min={today}
                  max={addDays(today, 60)}
                  unavailable={(d: string) => !data.days.includes(d)}
                  onValueChange={(value) => {
                    if (typeof value === "string") {
                      setDate(value);
                      setSelected("");
                      setLoading(true);
                    }
                  }}
                />
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock3 className="size-3.5" />
                  Mountain Time
                </p>
              </div>
              <div
                className="flex min-w-0 flex-col gap-4"
                aria-live="polite"
                aria-busy={loading}
              >
                <p className="text-sm font-medium">{dateLabel(activeDate)}</p>
                {loading ? (
                  <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" />
                    Finding openings…
                  </div>
                ) : data.slots.length ? (
                  <ToggleGroup
                    aria-label="Interview time"
                    value={selected ? [selected] : []}
                    onValueChange={(value) => setSelected(value[0] || "")}
                    variant="slot"
                    size="lg"
                    className="grid max-h-80 w-full grid-cols-2 gap-2 overflow-y-auto pr-1"
                  >
                    {data.slots.map((s) => (
                      <ToggleGroupItem
                        key={s.start}
                        value={String(s.start)}
                        aria-label={`${formatTime(s.start)}, ${(s.end - s.start) / MINUTE} minutes`}
                      >
                        {formatTime(s.start)}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                ) : (
                  <NoInterviews
                    title="No openings"
                    description="Try another member or check back for new availability."
                  />
                )}
                {!loading && !data.slots.length && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDate("");
                      refresh();
                    }}
                  >
                    Find next opening
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="[--card-spacing:--spacing(6)]">
          <CardHeader>
            <CardTitle>
              <span className="flex items-center gap-3">
                <span className="step-number">2</span>
                {edit || staffEdit ? "Confirm the change" : "Your details"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="flex flex-col gap-6">
              <div className="flex flex-col gap-3 rounded-lg bg-secondary p-4 text-sm">
                <p className="font-medium">
                  {slot
                    ? dateLabel(localDate(slot.start))
                    : "Select an interview time"}
                </p>
                {slot && (
                  <p>
                    {formatTime(slot.start)} – {formatTime(slot.end)}{" "}
                    <span className="text-muted-foreground">
                      · {(slot.end - slot.start) / MINUTE} min
                    </span>
                  </p>
                )}
                <p className="flex items-start gap-2 text-muted-foreground">
                  <UserRound className="mt-0.5 size-4 shrink-0" />
                  {member
                    ? data.members.find((m) => m.id === member)?.name
                    : "Any available member"}
                </p>
                <p className="flex items-start gap-2 text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" />
                  {location}
                </p>
              </div>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="firstName">First name</FieldLabel>
                  <Input
                    id="firstName"
                    name="firstName"
                    autoComplete="given-name"
                    defaultValue={edit?.firstName || staffEdit?.firstName}
                    required
                    maxLength={80}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="lastName">Last name</FieldLabel>
                  <Input
                    id="lastName"
                    name="lastName"
                    autoComplete="family-name"
                    defaultValue={edit?.lastName || staffEdit?.lastName}
                    required
                    maxLength={80}
                  />
                </Field>
              </FieldGroup>
              <Button
                size="lg"
                type="submit"
                disabled={!slot || loading || pending}
              >
                {pending ? (
                  <LoaderCircle
                    data-icon="inline-start"
                    className="animate-spin"
                  />
                ) : null}
                {edit || staffEdit
                  ? "Reschedule interview"
                  : "Confirm interview"}
                <ArrowRight data-icon="inline-end" />
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {slot && selectedMember
                  ? `You'll meet with ${selectedMember.name}. `
                  : ""}
                Save the private edit link on your confirmation page to make
                changes later.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
