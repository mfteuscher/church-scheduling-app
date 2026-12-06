"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { messageFor } from "@/lib/client";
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
import { Alert, AlertTitle } from "@/components/ui/alert";
import { ErrorMessage } from "./feedback";
export function AccountSettings() {
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(false),
    [pending, setPending] = useState(false);
  return (
    <Card className="[--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>
          Other signed-in sessions will be signed out.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex max-w-md flex-col gap-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            setError("");
            setSuccess(false);
            setPending(true);
            try {
              const result = await authClient.changePassword({
                currentPassword: String(f.get("currentPassword")),
                newPassword: String(f.get("newPassword")),
                revokeOtherSessions: true,
              });
              if (result.error) {
                setError(
                  result.error.message || "Unable to change your password.",
                );
                return;
              }
              setSuccess(true);
              form.reset();
            } catch (e) {
              setError(messageFor(e));
            } finally {
              setPending(false);
            }
          }}
        >
          {error && <ErrorMessage message={error} />}
          {success && (
            <Alert>
              <AlertTitle>Password changed.</AlertTitle>
            </Alert>
          )}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="currentPassword">
                Current password
              </FieldLabel>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="newPassword">New password</FieldLabel>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </Field>
          </FieldGroup>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
