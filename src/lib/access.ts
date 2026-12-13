import { and, eq } from "drizzle-orm";
import type { Database } from "@/db";
import { members } from "@/db/schema";
export type Staff = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "presidency";
  memberId: string | null;
};
export function administratorEmails() {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string) {
  return administratorEmails().includes(email.trim().toLowerCase());
}
export async function accessForEmail(db: Database, email: string) {
  const normalized = email.toLowerCase().trim();
  if (isAdminEmail(normalized))
    return { role: "admin" as const, memberId: null };
  const [member] = await db
    .select()
    .from(members)
    .where(and(eq(members.email, normalized), eq(members.active, true)));
  return member ? { role: "presidency" as const, memberId: member.id } : null;
}
