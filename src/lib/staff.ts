import { headers } from "next/headers";
import { getDb } from "@/db";
import { authConfigured, getAuth } from "./auth";
import { accessForEmail, type Staff } from "./access";
import { AppError } from "./errors";
export async function currentStaff(): Promise<Staff | null> {
  if (!authConfigured()) return null;
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session?.user.emailVerified) return null;
  const access = await accessForEmail(getDb(), session.user.email);
  return access
    ? {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        ...access,
      }
    : null;
}
export async function requireStaff() {
  const staff = await currentStaff();
  if (!staff) throw new AppError("Sign in with an approved account.", 401);
  return staff;
}

export async function authenticatedUser() {
  if (!authConfigured()) return null;
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.user.emailVerified ? session.user : null;
}
