"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { OnboardingData } from "@/lib/transitions";
import { positionTitle } from "@/lib/positions";
import { formatDate, formatTime } from "@/lib/time";
import { requestJson, messageFor } from "@/lib/client";
import { ScheduleEditor } from "./schedule-editor";
import { SignOutButton } from "./sign-in-button";
import { ErrorMessage, NoInterviews } from "./feedback";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Field,
  FieldSet,
  FieldLegend,
  FieldLabel,
} from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
export function Onboarding({
  initial,
  name,
}: {
  initial: OnboardingData;
  name: string;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial),
    [step, setStep] = useState(
      initial.draft
        ? initial.interviews.length
          ? "review"
          : "completing"
        : "schedule",
    ),
    [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [confirm, setConfirm] = useState(false);
  const title = positionTitle(data.position),
    draft = data.draft;
  useEffect(() => {
    if (!initial.draft || initial.interviews.length) return;
    let active = true;
    async function resume() {
      try {
        const result = await requestJson<{ completed: boolean }>(
          `/api/onboarding/${initial.id}`,
          {
            method: "POST",
            body: JSON.stringify({ action: "completeIfEmpty", payload: {} }),
          },
        );
        if (!active) return;
        if (result.completed) {
          router.replace("/dashboard");
          router.refresh();
        } else {
          const updated = await requestJson<OnboardingData>(
            `/api/onboarding/${initial.id}`,
          );
          if (active) {
            setData(updated);
            setStep("review");
          }
        }
      } catch (e) {
        if (active) {
          setError(messageFor(e));
          setStep("schedule");
        }
      }
    }
    void resume();
    return () => {
      active = false;
    };
  }, [initial.id, initial.draft, initial.interviews.length, router]);
  async function refresh() {
    const updated = await requestJson<OnboardingData>(
      `/api/onboarding/${data.id}`,
    );
    if (updated.draft && !updated.interviews.length) {
      const result = await requestJson<{ completed: boolean }>(
        `/api/onboarding/${data.id}`,
        {
          method: "POST",
          body: JSON.stringify({ action: "completeIfEmpty", payload: {} }),
        },
      );
      if (result.completed) {
        setStep("completing");
        router.replace("/dashboard");
        router.refresh();
        return;
      }
      return refresh();
    }
    setData(updated);
    setStep("review");
    setSelected([]);
    setConfirm(false);
  }
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-3">
          <p className="eyebrow">Presidency onboarding</p>
          <h1 className="display-title">Set up as {title}</h1>
          <p className="text-sm text-muted-foreground">
            {step === "completing"
              ? "Completing onboarding…"
              : step === "schedule"
                ? "1. Set your availability"
                : "2. Choose interviews to adopt"}
          </p>
        </div>
        <SignOutButton />
      </div>
      {error && <ErrorMessage message={error} />}
      {step === "completing" ? (
        <p role="status" className="text-sm text-muted-foreground">
          Activating your availability…
        </p>
      ) : step === "schedule" ? (
        <ScheduleEditor
          member={{
            id: "onboarding",
            name,
            email: data.email,
            title,
            sortOrder: data.position,
            duration: draft?.duration || 10,
            active: false,
          }}
          availability={(draft?.windows || []).map(
            (
              w: { weekday: number; startMinute: number; endMinute: number },
              i: number,
            ) => ({ ...w, id: String(i), memberId: "onboarding" }),
          )}
          exceptions={(draft?.dates || []).map((date: string, i: number) => ({
            id: String(i),
            memberId: "onboarding",
            date,
          }))}
          submitLabel={
            data.interviews.length
              ? "Save and review interviews"
              : "Complete onboarding"
          }
          onSaved={() => {}}
          onSubmitSchedule={async (payload) => {
            const result = await requestJson<{
              conflicts: number;
              completed: boolean;
            }>(`/api/onboarding/${data.id}`, {
              method: "POST",
              body: JSON.stringify({ action: "schedule", payload }),
            });
            if (result.completed) {
              setStep("completing");
              router.replace("/dashboard");
              router.refresh();
            } else {
              await refresh();
            }
            return result;
          }}
        />
      ) : (
        <Card className="[--card-spacing:--spacing(6)]">
          <CardHeader>
            <CardTitle>Upcoming interviews</CardTitle>
            <CardDescription>
              Select the interviews you will adopt. Their booked times stay the
              same, including times outside your weekly hours.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <Alert>
              <AlertTitle>Unselected interviews will be canceled</AlertTitle>
              <AlertDescription>
                After onboarding, you’ll receive a list of people to text about
                their cancellation. No messages are sent automatically.
              </AlertDescription>
            </Alert>
            {data.interviews.length ? (
              <FieldSet>
                <FieldLegend>Interviews to adopt</FieldLegend>
                {data.interviews.map((i) => (
                  <Field orientation="horizontal" key={i.id}>
                    <Checkbox
                      id={`adopt-${i.id}`}
                      checked={selected.includes(i.id)}
                      onCheckedChange={(checked) => {
                        setConfirm(false);
                        setSelected((current) =>
                          checked === true
                            ? [...current.filter((id) => id !== i.id), i.id]
                            : current.filter((id) => id !== i.id),
                        );
                      }}
                    />
                    <FieldLabel htmlFor={`adopt-${i.id}`}>
                      <span className="flex flex-col gap-1">
                        <span>
                          {i.firstName} {i.lastName}
                        </span>
                        <span className="text-xs font-normal text-muted-foreground">
                          {formatDate(i.start)} · {formatTime(i.start)}–
                          {formatTime(i.end)}
                        </span>
                      </span>
                    </FieldLabel>
                  </Field>
                ))}
              </FieldSet>
            ) : (
              <NoInterviews
                title="No interviews to inherit"
                description="You can complete onboarding with your new availability."
              />
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setStep("schedule");
                  setConfirm(false);
                }}
              >
                Edit availability
              </Button>
              <Button
                variant="outline"
                disabled={pending}
                onClick={async () => {
                  try {
                    await refresh();
                  } catch (e) {
                    setError(messageFor(e));
                  }
                }}
              >
                Refresh interview list
              </Button>
            </div>
            {!confirm ? (
              <Button className="self-start" onClick={() => setConfirm(true)}>
                Review handoff
              </Button>
            ) : (
              <Alert>
                <AlertTitle>Complete the handoff?</AlertTitle>
                <AlertDescription>
                  {selected.length} interview{selected.length === 1 ? "" : "s"}{" "}
                  will be adopted. {data.interviews.length - selected.length}{" "}
                  will be canceled. Your availability and presidency access will
                  become active.
                </AlertDescription>
                <Button
                  className="mt-4"
                  disabled={pending}
                  onClick={async () => {
                    setPending(true);
                    setError("");
                    try {
                      await requestJson(`/api/onboarding/${data.id}`, {
                        method: "POST",
                        body: JSON.stringify({
                          action: "finish",
                          payload: {
                            selectedIds: selected,
                            reviewVersion: data.reviewVersion,
                          },
                        }),
                      });
                      router.push("/dashboard");
                      router.refresh();
                    } catch (e) {
                      setError(messageFor(e));
                      try {
                        await refresh();
                      } catch {}
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  {pending ? "Completing…" : "Complete onboarding"}
                </Button>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
