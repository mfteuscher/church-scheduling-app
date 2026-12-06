"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "./feedback";
import { messageFor } from "@/lib/client";

export function SignInButton({ enabled }: { enabled: boolean }) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorMessage message={error} />}
      <Button
        size="lg"
        disabled={!enabled || pending}
        onClick={async () => {
          setPending(true);
          setError("");
          try {
            const result = await authClient.signIn.social({
              provider: "google",
              callbackURL: "/dashboard",
              errorCallbackURL: "/sign-in?error=access",
            });
            if (result.error) {
              setError(result.error.message || "Unable to sign in.");
              setPending(false);
            }
          } catch (e) {
            setError(messageFor(e));
            setPending(false);
          }
        }}
      >
        <svg viewBox="0 0 24 24" data-icon="inline-start" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3.1v2.6h3.3c1.9-1.8 2.9-4.4 2.9-7.6ZM12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.6a6 6 0 0 1-9-3.1H3v2.7A10 10 0 0 0 12 22ZM6.4 13.9a6 6 0 0 1 0-3.8V7.4H3a10 10 0 0 0 0 9.2l3.4-2.7ZM12 6a5.4 5.4 0 0 1 3.9 1.5l2.9-2.8A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.4l3.4 2.7A6 6 0 0 1 12 6Z"
          />
        </svg>
        {pending ? "Opening Google…" : "Continue with Google"}
      </Button>
    </div>
  );
}
export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}

export function PasswordSignIn({
  enabled,
  returnTo = "/dashboard",
}: {
  enabled: boolean;
  returnTo?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        setPending(true);
        const f = new FormData(e.currentTarget);
        try {
          const result = await authClient.signIn.username({
            username: String(f.get("username")),
            password: String(f.get("password")),
          });
          if (result.error) {
            setError("Unable to sign in. Check your username and password.");
            return;
          }
          router.push(returnTo);
          router.refresh();
        } catch (e) {
          setError(messageFor(e));
        } finally {
          setPending(false);
        }
      }}
    >
      {error && <ErrorMessage message={error} />}
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="username">Username</FieldLabel>
          <Input
            id="username"
            name="username"
            autoComplete="username"
            required
            disabled={!enabled}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            disabled={!enabled}
          />
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" disabled={!enabled || pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
