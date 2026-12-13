"use client";
import { useState } from "react";
import type { Member } from "@/db/schema";
import { requestJson, messageFor } from "@/lib/client";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { ErrorMessage } from "./feedback";
export function MemberPasswordForm({ member }: { member: Member }) {
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(false),
    [pending, setPending] = useState(false);
  return (
    <form
      className="border-border mt-6 flex flex-col gap-4 border-t pt-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          f = new FormData(form);
        setPending(true);
        setError("");
        setSuccess(false);
        try {
          await requestJson("/api/staff", {
            method: "PATCH",
            body: JSON.stringify({
              resource: "credentials",
              payload: {
                memberId: member.id,
                username: f.get("username"),
                password: f.get("password"),
              },
            }),
          });
          setSuccess(true);
          form.reset();
        } catch (e) {
          setError(messageFor(e));
        } finally {
          setPending(false);
        }
      }}
    >
      <p className="text-sm font-medium">Password sign-in</p>
      {error && <ErrorMessage message={error} />}
      {success && (
        <Alert>
          <AlertTitle>
            Password sign-in saved. Existing sessions were signed out.
          </AlertTitle>
        </Alert>
      )}
      <FieldGroup className="grid sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`login-${member.id}`}>Username</FieldLabel>
          <Input
            id={`login-${member.id}`}
            name="username"
            autoComplete="off"
            required
            minLength={3}
            maxLength={30}
            pattern="[a-zA-Z0-9_.]+"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`pass-${member.id}`}>New password</FieldLabel>
          <Input
            id={`pass-${member.id}`}
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
          />
        </Field>
      </FieldGroup>
      <p className="text-muted-foreground text-xs">
        Use at least 12 characters. Share the credentials with this member
        privately.
      </p>
      <Button
        type="submit"
        variant="outline"
        disabled={pending}
        className="self-start"
      >
        {pending ? "Saving…" : "Set password sign-in"}
      </Button>
    </form>
  );
}
