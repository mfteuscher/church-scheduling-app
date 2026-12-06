import { redirect } from "next/navigation";
import { currentTime } from "@/lib/time";
import { getDb } from "@/db";
import { invitations } from "@/db/schema";
import { and, eq, gt } from "drizzle-orm";
import { currentStaff, authenticatedUser } from "@/lib/staff";
import { Dashboard } from "@/components/dashboard";
export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };
export default async function DashboardPage() {
  const staff = await currentStaff();
  if (!staff) {
    const identity = await authenticatedUser();
    if (identity) {
      const [pending] = await getDb()
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.claimedUserId, identity.id),
            eq(invitations.status, "pending"),
            gt(invitations.expiresAt, currentTime()),
          ),
        );
      if (pending) redirect(`/onboarding/${pending.id}`);
    }
    redirect("/sign-in");
  }
  return (
    <Dashboard
      staff={staff}
      location={process.env.CHURCH_LOCATION || "Church meetinghouse"}
    />
  );
}
