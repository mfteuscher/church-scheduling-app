import { getDb } from "@/db";
import { authConfigured } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { body, endpoint, json, sameOrigin } from "@/lib/http";
import { claimInstallation } from "@/lib/installation";
import { applicationOrigin } from "@/lib/origin";

export function POST(request: Request) {
  return endpoint(async () => {
    if (!authConfigured()) throw new AppError("Setup is unavailable.", 404);
    sameOrigin(request);
    await claimInstallation(getDb(), await body(request));
    return json({ bookingUrl: applicationOrigin() }, 201);
  });
}
