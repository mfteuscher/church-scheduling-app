"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, Copy, MapPin, Pencil, X } from "lucide-react";
import type { Interview, PublicMember } from "@/db/schema";
import { formatDate, formatTime, MINUTE } from "@/lib/time";
import { requestJson, messageFor } from "@/lib/client";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { BookingForm } from "./booking-form";
import { ErrorMessage } from "./feedback";
export function ReservationPanel({
  booking,
  member,
  token,
  location,
  editable,
  created,
}: {
  booking: Pick<
    Interview,
    "firstName" | "lastName" | "start" | "end" | "status"
  >;
  member: PublicMember;
  token: string;
  location: string;
  editable: boolean;
  created: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false),
    [confirmCancel, setConfirmCancel] = useState(false),
    [rename, setRename] = useState(false);
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [copied, setCopied] = useState(false),
    [changed, setChanged] = useState(false);
  async function mutate(payload: unknown) {
    setPending(true);
    setError("");
    try {
      await requestJson(`/api/reservations/${token}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setRename(false);
      setConfirmCancel(false);
      setChanged(true);
      router.refresh();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorMessage message={error} />}
      <Card className="mx-auto w-full max-w-2xl [--card-spacing:--spacing(7)]">
        <CardHeader>
          <div className="mb-3 flex items-center justify-between gap-4">
            <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
              {booking.status === "canceled" ? (
                <X className="size-5" />
              ) : (
                <Check className="size-5" />
              )}
            </span>
            <Badge
              variant={booking.status === "canceled" ? "secondary" : "outline"}
            >
              {booking.status === "canceled" ? "Canceled" : "Confirmed"}
            </Badge>
          </div>
          <CardTitle>
            <h1 className="section-title">
              {booking.status === "canceled"
                ? "Interview canceled"
                : created && !changed
                  ? "Your interview is confirmed"
                  : "Your interview"}
            </h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="font-serif text-xl">{formatDate(booking.start)}</p>
            <p className="text-lg">
              {formatTime(booking.start)} – {formatTime(booking.end)}
            </p>
            <p className="text-sm text-muted-foreground">
              Mountain Time · {(booking.end - booking.start) / MINUTE} minutes
            </p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="text-muted-foreground">Attendee</dt>
            <dd>
              {booking.firstName} {booking.lastName}
            </dd>
            <dt className="text-muted-foreground">Meeting with</dt>
            <dd>
              {member.name}
              <span className="block text-xs text-muted-foreground">
                {member.title}
              </span>
            </dd>
            <dt className="text-muted-foreground">
              <MapPin className="size-4" aria-label="Location" />
            </dt>
            <dd>{location}</dd>
          </dl>
          {booking.status === "confirmed" && (
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/reservations/${token}/calendar`}
                className={buttonVariants({ variant: "outline" })}
              >
                <CalendarPlus data-icon="inline-start" />
                Add to calendar
              </a>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${window.location.origin}/reservation/${token}`,
                    );
                    setCopied(true);
                  } catch {
                    setError(
                      "Copy the address from your browser to save this link.",
                    );
                  }
                }}
              >
                <Copy data-icon="inline-start" />
                {copied ? "Link copied" : "Copy edit link"}
              </Button>
            </div>
          )}
          {booking.status === "confirmed" && (
            <Alert>
              <AlertTitle>Keep your edit link</AlertTitle>
              <AlertDescription>
                Anyone with this link can change this interview. No confirmation
                email or reminder will be sent.
              </AlertDescription>
            </Alert>
          )}
          {changed && booking.status === "confirmed" && (
            <Alert>
              <AlertTitle>Update your calendar</AlertTitle>
              <AlertDescription>
                Remove or update the old calendar event, then download the new
                one.
              </AlertDescription>
            </Alert>
          )}
          {rename && editable && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  action: "rename",
                  firstName: f.get("firstName"),
                  lastName: f.get("lastName"),
                });
              }}
              className="flex flex-col gap-4"
            >
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="renameFirst">First name</FieldLabel>
                  <Input
                    id="renameFirst"
                    name="firstName"
                    defaultValue={booking.firstName}
                    required
                    maxLength={80}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="renameLast">Last name</FieldLabel>
                  <Input
                    id="renameLast"
                    name="lastName"
                    defaultValue={booking.lastName}
                    required
                    maxLength={80}
                  />
                </Field>
              </FieldGroup>
              <Button type="submit" disabled={pending}>
                Save name
              </Button>
            </form>
          )}
          {confirmCancel && editable && (
            <Alert>
              <AlertTitle>Cancel this interview?</AlertTitle>
              <AlertDescription>
                Your time will become available to someone else.
              </AlertDescription>
              <div className="mt-3 flex gap-2">
                <Button
                  variant="destructive"
                  onClick={() => mutate({ action: "cancel" })}
                  disabled={pending}
                >
                  Yes, cancel interview
                </Button>
                <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
                  Keep interview
                </Button>
              </div>
            </Alert>
          )}
          {!editable && booking.status === "confirmed" && (
            <p className="text-sm text-muted-foreground">
              This interview has started. Contact the presidency to make
              changes.
            </p>
          )}
        </CardContent>
        {editable && (
          <CardFooter className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setEditing(!editing);
                setConfirmCancel(false);
              }}
            >
              <Pencil data-icon="inline-start" />
              {editing ? "Close rescheduling" : "Reschedule"}
            </Button>
            <Button variant="ghost" onClick={() => setRename(!rename)}>
              Edit name
            </Button>
            <Button
              variant="destructive"
              onClick={() => setConfirmCancel(!confirmCancel)}
            >
              Cancel interview
            </Button>
          </CardFooter>
        )}
      </Card>
      {editing && editable && (
        <section className="flex flex-col gap-5">
          <h2 className="section-title">Choose a new time</h2>
          <BookingForm
            location={location}
            edit={{
              token,
              firstName: booking.firstName,
              lastName: booking.lastName,
            }}
            onComplete={() => {
              setEditing(false);
              setChanged(true);
            }}
          />
        </section>
      )}
    </div>
  );
}
