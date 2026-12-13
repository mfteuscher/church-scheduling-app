"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { messageFor, requestJson } from "@/lib/client";

const inputClass =
  "border-input bg-background w-full rounded-md border px-3 py-2";

export function SetupForm() {
  const [bookingUrl, setBookingUrl] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const fields = new FormData(event.currentTarget);
      const result = await requestJson<{ bookingUrl: string }>("/api/setup", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      setBookingUrl(result.bookingUrl);
    } catch (error) {
      setError(messageFor(error));
    } finally {
      setPending(false);
    }
  }

  if (bookingUrl) {
    return (
      <div className="space-y-4">
        <p>Administrator account created.</p>
        <div className="space-y-1">
          <p className="font-medium">Public booking link</p>
          <a className="text-primary break-all underline" href={bookingUrl}>
            {bookingUrl}
          </a>
        </div>
        <Link className="text-primary underline" href="/sign-in">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      method="post"
      action="/api/setup"
      className="space-y-4"
      onSubmit={submit}
    >
      <label className="block space-y-1">
        <span>Setup key from Vercel</span>
        <input
          className={inputClass}
          name="setupKey"
          type="password"
          autoComplete="off"
          required
          maxLength={256}
        />
      </label>
      <label className="block space-y-1">
        <span>Your name</span>
        <input
          className={inputClass}
          name="name"
          autoComplete="name"
          required
          maxLength={80}
        />
      </label>
      <label className="block space-y-1">
        <span>Administrator username</span>
        <input
          className={inputClass}
          name="username"
          autoComplete="username"
          required
          minLength={3}
          maxLength={30}
        />
      </label>
      <label className="block space-y-1">
        <span>Administrator password (at least 12 characters)</span>
        <input
          className={inputClass}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}{" "}
          <Link className="underline" href="/sign-in">
            Go to sign in
          </Link>
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-primary-foreground rounded-md px-4 py-2 font-medium disabled:opacity-60"
      >
        {pending ? "Creating account…" : "Create administrator account"}
      </button>
    </form>
  );
}
