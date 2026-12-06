"use client";
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Clock3,
  Settings2,
  Users,
  ArrowUpRight,
  Plus,
  X,
  LoaderCircle,
} from "lucide-react";
import type {
  Availability,
  AvailabilityException,
  Interview,
  Member,
} from "@/db/schema";
import type { Staff } from "@/lib/access";
import { formatDate, formatTime, localDate } from "@/lib/time";
import { requestJson, messageFor } from "@/lib/client";
import { cn } from "@/lib/utils";
import { SiteHeader } from "./site-header";
import { SignOutButton } from "./sign-in-button";
import { ScheduleEditor } from "./schedule-editor";
import { AccountSettings } from "./account-settings";
import {
  InvitationManager,
  type PendingInvitation,
} from "./invitation-manager";
import { BookingForm } from "./booking-form";
import { ErrorMessage, NoInterviews } from "./feedback";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
interface DashboardInterview extends Omit<
  Interview,
  "tokenHash" | "createdAt"
> {
  conflict: boolean;
}
interface DashboardData {
  now: number;
  members: Member[];
  availability: Availability[];
  exceptions: AvailabilityException[];
  interviews: DashboardInterview[];
  invitations: PendingInvitation[];
  notices: {
    id: string;
    firstName: string;
    lastName: string;
    start: number;
    end: number;
  }[];
}
export function Dashboard({
  staff,
  location,
}: {
  staff: Staff;
  location: string;
}) {
  const [section, setSection] = useState("interviews");
  const [scope, setScope] = useState(staff.memberId || "all");
  const [scheduleMember, setScheduleMember] = useState(staff.memberId || "");
  const [data, setData] = useState<DashboardData>();
  const [error, setError] = useState("");
  const [history, setHistory] = useState(false),
    [create, setCreate] = useState(false);
  const [editing, setEditing] = useState<DashboardInterview>();
  const load = useCallback(async () => {
    try {
      setData(await requestJson<DashboardData>("/api/staff"));
    } catch (e) {
      setError(messageFor(e));
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    requestJson<DashboardData>("/api/staff", { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(messageFor(e));
      });
    return () => controller.abort();
  }, []);
  const activeMember =
    scheduleMember || data?.members.find((m) => m.active)?.id;
  const scheduled =
    data?.interviews.filter(
      (i) => i.status === "confirmed" && i.end > (data?.now || 0),
    ) || [];
  const conflicts = scheduled.filter((i) => i.conflict);
  const list = (data?.interviews || [])
    .filter(
      (i) =>
        (scope === "all" || i.memberId === scope) &&
        (history
          ? i.status === "canceled" || i.end <= (data?.now || 0)
          : i.status === "confirmed" && i.end > (data?.now || 0)),
    )
    .sort((a, b) => (history ? b.start - a.start : a.start - b.start));
  const dates = [...new Set(list.map((i) => localDate(i.start)))];
  const member = data?.members.find((m) => m.id === activeMember);
  const navigation = [
    { key: "interviews", label: "Interviews", icon: CalendarDays },
    { key: "availability", label: "Availability", icon: Clock3 },
    { key: "account", label: "Account", icon: Settings2 },
    ...(staff.role === "admin"
      ? [{ key: "settings", label: "Presidency", icon: Users }]
      : []),
  ];
  async function cancel(id: string) {
    try {
      await requestJson("/api/staff", {
        method: "PATCH",
        body: JSON.stringify({
          resource: "interview",
          payload: { id, action: "cancel" },
        }),
      });
      setEditing(undefined);
      await load();
    } catch (e) {
      setError(messageFor(e));
    }
  }
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader dashboard />
      <div className="page-shell grid flex-1 gap-8 py-8 lg:grid-cols-[190px_minmax(0,1fr)] lg:py-10">
        <aside className="flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary font-serif text-primary">
              {staff.name.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{staff.name}</p>
              <Badge variant="outline">
                {staff.role === "admin" ? "Administrator" : "Presidency"}
              </Badge>
            </div>
          </div>
          <nav
            aria-label="Dashboard"
            className="flex flex-wrap gap-1 lg:flex-col"
          >
            {navigation.map((n) => (
              <Button
                key={n.key}
                variant={section === n.key ? "secondary" : "ghost"}
                className="justify-start"
                aria-current={section === n.key ? "page" : undefined}
                onClick={() => {
                  setSection(n.key);
                  setEditing(undefined);
                  setCreate(false);
                }}
              >
                <n.icon data-icon="inline-start" />
                {n.label}
              </Button>
            ))}
          </nav>
          <div className="hidden text-xs text-muted-foreground lg:block">
            {location}
            <br />
            Mountain Time
          </div>
          <div className="mt-auto hidden lg:block">
            <SignOutButton />
          </div>
        </aside>
        <main id="main" className="flex min-w-0 flex-col gap-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-2">
              <p className="eyebrow">
                {staff.role === "admin"
                  ? "Administration"
                  : "Presidency dashboard"}
              </p>
              <h1 className="display-title">
                {section === "interviews"
                  ? scope === staff.memberId
                    ? "My interviews"
                    : "Interviews"
                  : section === "availability"
                    ? "Availability"
                    : section === "account"
                      ? "My account"
                      : "Presidency members"}
              </h1>
            </div>
            {section === "interviews" && (
              <Button
                onClick={() => {
                  setCreate(!create);
                  setEditing(undefined);
                }}
                variant="outline"
              >
                <Plus data-icon="inline-start" />
                {create ? "Close booking" : "New interview"}
              </Button>
            )}
          </div>
          {error && <ErrorMessage message={error} />}
          {!data && !error && (
            <p
              role="status"
              className="flex items-center gap-2 text-muted-foreground"
            >
              <LoaderCircle className="size-4 animate-spin" />
              Loading your dashboard…
            </p>
          )}
          {data && staff.role === "presidency" && data.notices.length > 0 && (
            <Alert>
              <AlertTitle>
                Text these people: their interviews were canceled
              </AlertTitle>
              <AlertDescription>
                These interviews were not adopted during a presidency handoff.
                Let each person know by text, then mark them as contacted.
              </AlertDescription>
              <div className="mt-4 flex flex-col gap-3">
                {data.notices.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="text-sm">
                      {n.firstName} {n.lastName} · {formatDate(n.start)},{" "}
                      {formatTime(n.start)}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await requestJson("/api/staff", {
                            method: "PATCH",
                            body: JSON.stringify({
                              resource: "contacted",
                              payload: { id: n.id },
                            }),
                          });
                          await load();
                        } catch (e) {
                          setError(messageFor(e));
                        }
                      }}
                    >
                      Marked as texted
                    </Button>
                  </div>
                ))}
              </div>
            </Alert>
          )}
          {data && section === "interviews" && (
            <>
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    label: "Today",
                    value: scheduled.filter(
                      (i) =>
                        localDate(i.start) === localDate(data?.now || 0) &&
                        (scope === "all" || i.memberId === scope),
                    ).length,
                  },
                  {
                    label: "Upcoming",
                    value: scheduled.filter(
                      (i) => scope === "all" || i.memberId === scope,
                    ).length,
                  },
                  {
                    label: "Need attention",
                    value: conflicts.filter(
                      (i) => scope === "all" || i.memberId === scope,
                    ).length,
                  },
                ].map((s) => (
                  <Card key={s.label}>
                    <CardHeader>
                      <CardTitle>{s.label}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="font-serif text-3xl">{s.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {!!conflicts.length && (
                <Alert variant="destructive">
                  <AlertTitle>
                    {conflicts.length} interview
                    {conflicts.length === 1 ? "" : "s"} outside current
                    availability
                  </AlertTitle>
                  <AlertDescription>
                    These interviews are still scheduled. Review them before
                    rescheduling or canceling.
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <Field className="max-w-xs">
                  <FieldLabel htmlFor="interviewScope">
                    Show interviews for
                  </FieldLabel>
                  <NativeSelect
                    className="w-full"
                    id="interviewScope"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                  >
                    <NativeSelectOption value="all">
                      All presidency members
                    </NativeSelectOption>
                    {data.members
                      .filter((m) => m.active)
                      .map((m) => (
                        <NativeSelectOption key={m.id} value={m.id}>
                          {m.id === staff.memberId ? "My interviews" : m.name}
                        </NativeSelectOption>
                      ))}
                  </NativeSelect>
                </Field>
                <ToggleGroup
                  value={[history ? "history" : "upcoming"]}
                  onValueChange={(v) => {
                    if (v[0]) setHistory(v[0] === "history");
                  }}
                  variant="outline"
                >
                  <ToggleGroupItem value="upcoming">Upcoming</ToggleGroupItem>
                  <ToggleGroupItem value="history">History</ToggleGroupItem>
                </ToggleGroup>
              </div>
              {create && (
                <section className="flex flex-col gap-4">
                  <h2 className="section-title">New interview</h2>
                  <BookingForm location={location} />
                </section>
              )}
              {editing && (
                <Card className="[--card-spacing:--spacing(6)]">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle>Manage interview</CardTitle>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Close interview editor"
                        onClick={() => setEditing(undefined)}
                      >
                        <X />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-6">
                    <StaffInterviewEditor
                      key={editing.id}
                      interview={editing}
                      onSaved={async () => {
                        setEditing(undefined);
                        await load();
                      }}
                      onCancel={() => cancel(editing.id)}
                    />
                    {editing.status === "confirmed" && (
                      <BookingForm
                        location={location}
                        key={editing.id}
                        staffEdit={{
                          id: editing.id,
                          firstName: editing.firstName,
                          lastName: editing.lastName,
                        }}
                        onComplete={async () => {
                          setEditing(undefined);
                          await load();
                        }}
                      />
                    )}
                  </CardContent>
                </Card>
              )}
              {!list.length && (
                <NoInterviews
                  description={
                    history
                      ? "Past and canceled interviews will appear here."
                      : "Share the booking page when your availability is ready."
                  }
                />
              )}
              {dates.map((d) => (
                <section key={d} className="flex flex-col gap-3">
                  <h2 className="flex items-center gap-3 text-sm font-medium">
                    {formatDate(
                      list.find((i) => localDate(i.start) === d)!.start,
                    )}
                    {d === localDate(data?.now || 0) && (
                      <Badge variant="secondary">Today</Badge>
                    )}
                  </h2>
                  <div className="overflow-hidden rounded-xl border border-border bg-card">
                    {list
                      .filter((i) => localDate(i.start) === d)
                      .map((i, index) => (
                        <div
                          key={i.id}
                          className={cn(
                            "flex flex-wrap items-center gap-4 px-5 py-5",
                            index > 0 && "border-t border-border",
                          )}
                        >
                          <div className="w-28 shrink-0">
                            <p className="text-sm font-medium">
                              {formatTime(i.start)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              until {formatTime(i.end)}
                            </p>
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <p className="break-words font-medium">
                              {i.firstName} {i.lastName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {i.hostName ||
                                data.members.find((m) => m.id === i.memberId)
                                  ?.name}
                            </p>
                          </div>
                          {i.status === "canceled" ? (
                            <Badge variant="secondary">Canceled</Badge>
                          ) : i.conflict ? (
                            <Badge variant="destructive">Needs attention</Badge>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditing(i);
                              setCreate(false);
                            }}
                          >
                            Manage
                            <ArrowUpRight data-icon="inline-end" />
                          </Button>
                        </div>
                      ))}
                  </div>
                </section>
              ))}
            </>
          )}
          {data && section === "availability" && (
            <>
              <Field className="max-w-sm">
                <FieldLabel htmlFor="scheduleMember">Schedule for</FieldLabel>
                <NativeSelect
                  className="w-full"
                  id="scheduleMember"
                  value={activeMember}
                  onChange={(e) => setScheduleMember(e.target.value)}
                >
                  {data.members
                    .filter((m) => m.active)
                    .map((m) => (
                      <NativeSelectOption key={m.id} value={m.id}>
                        {m.name}
                      </NativeSelectOption>
                    ))}
                </NativeSelect>
              </Field>
              {member && (
                <ScheduleEditor
                  key={member.id}
                  member={member}
                  availability={data.availability.filter(
                    (a) => a.memberId === member.id,
                  )}
                  exceptions={data.exceptions.filter(
                    (e) => e.memberId === member.id,
                  )}
                  onSaved={() => void load()}
                />
              )}
            </>
          )}
          {section === "account" && <AccountSettings />}
          {data && section === "settings" && staff.role === "admin" && (
            <>
              <Alert>
                <Settings2 />
                <AlertTitle>Administrator access</AlertTitle>
                <AlertDescription>
                  Your account can manage all interviews and schedules. It is
                  not offered for public booking.
                </AlertDescription>
              </Alert>
              <InvitationManager
                invitations={data.invitations}
                members={data.members}
                onSaved={() => void load()}
              />
            </>
          )}
        </main>
        <div className="lg:hidden">
          <SignOutButton />
        </div>
      </div>
    </div>
  );
}
function StaffInterviewEditor({
  interview,
  onSaved,
  onCancel,
}: {
  interview: DashboardInterview;
  onSaved: () => void;
  onCancel: () => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [cancel, setCancel] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorMessage message={error} />}
      <p className="text-sm text-muted-foreground">
        {formatDate(interview.start)} · {formatTime(interview.start)}
      </p>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setError("");
          const f = new FormData(e.currentTarget);
          try {
            await requestJson("/api/staff", {
              method: "PATCH",
              body: JSON.stringify({
                resource: "interview",
                payload: {
                  id: interview.id,
                  action: "rename",
                  firstName: f.get("firstName"),
                  lastName: f.get("lastName"),
                },
              }),
            });
            onSaved();
          } catch (e) {
            setError(messageFor(e));
          } finally {
            setPending(false);
          }
        }}
      >
        <FieldGroup className="grid sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="staffFirst">First name</FieldLabel>
            <Input
              id="staffFirst"
              name="firstName"
              defaultValue={interview.firstName}
              required
              maxLength={80}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="staffLast">Last name</FieldLabel>
            <Input
              id="staffLast"
              name="lastName"
              defaultValue={interview.lastName}
              required
              maxLength={80}
            />
          </Field>
        </FieldGroup>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={pending || interview.status === "canceled"}
          >
            Save name
          </Button>
          {interview.status === "confirmed" && (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setCancel(!cancel)}
            >
              Cancel interview
            </Button>
          )}
        </div>
      </form>
      {cancel && (
        <Alert>
          <AlertTitle>Cancel this interview?</AlertTitle>
          <AlertDescription>
            No email or text will be sent. Contact the attendee separately.
          </AlertDescription>
          <div className="mt-3 flex gap-2">
            <Button
              variant="destructive"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                try {
                  await onCancel();
                } finally {
                  setPending(false);
                }
              }}
            >
              Yes, cancel interview
            </Button>
            <Button variant="ghost" onClick={() => setCancel(false)}>
              Keep interview
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}
