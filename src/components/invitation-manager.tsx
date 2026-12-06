"use client";
import { useState } from "react";
import type { Member } from "@/db/schema";
import { POSITIONS } from "@/lib/positions";
import { requestJson, messageFor } from "@/lib/client";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { MemberPasswordForm } from "./roster-editor";
import { ErrorMessage } from "./feedback";
export interface PendingInvitation {
  id: string;
  position: number;
  email: string;
  expiresAt: number;
  status: string;
}
export function InvitationManager({
  members,
  invitations,
  onSaved,
}: {
  members: Member[];
  invitations: PendingInvitation[];
  onSaved: () => void;
}) {
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false),
    [link, setLink] = useState("");
  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorMessage message={error} />}
      {link && (
        <Alert>
          <AlertTitle>Invitation ready</AlertTitle>
          <AlertDescription>
            Copy this private, single-use link and send it to the incoming
            member. It expires in seven days.
          </AlertDescription>
          <div className="mt-3 flex flex-wrap gap-2">
            <Input aria-label="Invitation link" readOnly value={link} />
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                } catch {
                  setError("Select and copy the invitation link.");
                }
              }}
            >
              Copy invitation link
            </Button>
          </div>
        </Alert>
      )}
      {POSITIONS.map((position) => {
        const member = members.find(
            (m) => m.active && m.sortOrder === position.id,
          ),
          invite = invitations.find((i) => i.position === position.id);
        return (
          <Card key={position.id} className="[--card-spacing:--spacing(6)]">
            <CardHeader>
              <CardTitle>{position.title}</CardTitle>
              <CardDescription>
                {member
                  ? `Currently serving: ${member.name}`
                  : "Position is vacant"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {invite && (
                <Alert>
                  <AlertTitle>Invitation pending</AlertTitle>
                  <AlertDescription>
                    {invite.email} · expires{" "}
                    {new Date(invite.expiresAt).toLocaleDateString("en-US", {
                      timeZone: "America/Denver",
                    })}
                  </AlertDescription>
                  <Button
                    className="mt-3"
                    variant="outline"
                    disabled={pending}
                    onClick={async () => {
                      setPending(true);
                      try {
                        await requestJson("/api/staff", {
                          method: "PATCH",
                          body: JSON.stringify({
                            resource: "revokeInvite",
                            payload: { id: invite.id },
                          }),
                        });
                        setLink("");
                        onSaved();
                      } catch (e) {
                        setError(messageFor(e));
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    Revoke invitation
                  </Button>
                </Alert>
              )}
              <form
                className="flex flex-col gap-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  setPending(true);
                  setError("");
                  try {
                    const result = await requestJson<{ token: string }>(
                      "/api/staff",
                      {
                        method: "PATCH",
                        body: JSON.stringify({
                          resource: "invite",
                          payload: {
                            position: position.id,
                            email: f.get("email"),
                          },
                        }),
                      },
                    );
                    setLink(`${window.location.origin}/invite/${result.token}`);
                    onSaved();
                  } catch (e) {
                    setError(messageFor(e));
                  } finally {
                    setPending(false);
                  }
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor={`invite-${position.id}`}>
                      Incoming member’s email
                    </FieldLabel>
                    <Input
                      id={`invite-${position.id}`}
                      name="email"
                      type="email"
                      autoComplete="off"
                      required
                    />
                  </Field>
                </FieldGroup>
                <p className="text-xs text-muted-foreground">
                  {member
                    ? "The current member keeps access until the replacement completes onboarding."
                    : "The incoming member will set up their own account and availability."}
                  {invite
                    ? " Creating a new invitation revokes the previous one."
                    : ""}
                </p>
                <Button type="submit" className="self-start" disabled={pending}>
                  {pending
                    ? "Working…"
                    : member
                      ? "Invite replacement"
                      : "Create invitation"}
                </Button>
              </form>
              {member && <MemberPasswordForm member={member} />}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
