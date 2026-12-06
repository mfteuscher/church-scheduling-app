import { ZodError } from "zod";
import { AppError } from "./errors";
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
export async function endpoint(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ZodError)
      return json(
        { error: error.issues[0]?.message || "Check the form fields." },
        400,
      );
    if (error instanceof AppError)
      return json({ error: error.message }, error.status);
    if (
      error instanceof Error &&
      /interview_overlap|SQLITE_BUSY/.test(String(error.cause || error.message))
    )
      return json(
        {
          error:
            "That time is being booked. Please refresh and choose an available opening.",
        },
        409,
      );
    // Do not return database errors or request details to the browser.
    console.error(
      "Request failed:",
      error instanceof Error ? error.name : "Unknown error",
    );
    return json(
      { error: "Unable to complete this request. Please try again." },
      500,
    );
  }
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.BETTER_AUTH_URL
    ? new URL(process.env.BETTER_AUTH_URL).origin
    : new URL(request.url).origin;
  if (origin !== expected)
    throw new AppError("Request origin is not allowed.", 403);
}
export async function body(request: Request) {
  if (Number(request.headers.get("content-length")) > 32_768)
    throw new AppError("Request is too large.", 413);
  const text = await request.text();
  if (text.length > 32_768) throw new AppError("Request is too large.", 413);
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError("Invalid request.");
  }
}
