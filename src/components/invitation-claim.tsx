"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { requestJson, messageFor } from "@/lib/client";
import { positionTitle } from "@/lib/positions";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { ErrorMessage } from "./feedback";
export function InvitationClaim({
  token,
  invite,
  signedInEmail,
}: {
  token: string;
  invite: { email: string; position: number; existingAccount: boolean };
  signedInEmail: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  async function claim(payload: unknown) {
    setPending(true);
    setError("");
    try {
      const result = await requestJson<{ id: string }>(
        `/api/invitations/${token}`,
        { method: "POST", body: JSON.stringify(payload) },
      );
      if (!invite.existingAccount) {
        const credentials = payload as { username: string; password: string };
        const signedIn = await authClient.signIn.username(credentials);
        if (signedIn.error)
          throw new Error(
            "Your account was created. Sign in to continue onboarding.",
          );
      }
      router.push(`/onboarding/${result.id}`);
      router.refresh();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <Card className="mx-auto max-w-lg [--card-spacing:--spacing(7)]">
      <CardHeader>
        <CardTitle>
          <h1 className="section-title">
            Join as {positionTitle(invite.position)}
          </h1>
        </CardTitle>
        <CardDescription>{invite.email}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error && <ErrorMessage message={error} />}
        {invite.existingAccount ? (
          signedInEmail === invite.email ? (
            <Button disabled={pending} onClick={() => claim({})}>
              Accept invitation
            </Button>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                Sign in to your existing account to accept this invitation.
              </p>
              <Link
                className={buttonVariants()}
                href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`}
              >
                Sign in to accept
              </Link>
            </>
          )
        ) : (
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void claim({
                name: f.get("name"),
                username: f.get("username"),
                password: f.get("password"),
              });
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="inviteName">Your name</FieldLabel>
                <Input
                  id="inviteName"
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="inviteUsername">Username</FieldLabel>
                <Input
                  id="inviteUsername"
                  name="username"
                  autoComplete="username"
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_.]+"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="invitePassword">Password</FieldLabel>
                <Input
                  id="invitePassword"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </Field>
            </FieldGroup>
            <p className="text-muted-foreground text-xs">
              Use at least 12 characters. Next, set your availability and review
              upcoming interviews.
            </p>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating account…" : "Create account and continue"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
