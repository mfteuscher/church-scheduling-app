import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { createSchedulingService } from "@/lib/service";
import { currentTime } from "@/lib/time";
import { AppError } from "@/lib/errors";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ReservationPanel } from "@/components/reservation-panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your interview",
  robots: { index: false, follow: false },
};
export default async function ReservationPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { token } = await params;
  const service = createSchedulingService(getDb());
  const booking = await service.reservation(token).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const snapshot = await service.snapshot();
  const member = snapshot.members.find((m) => m.id === booking.memberId)!;
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="page-shell py-10 sm:py-14">
        <ReservationPanel
          booking={{
            firstName: booking.firstName,
            lastName: booking.lastName,
            start: booking.start,
            end: booking.end,
            status: booking.status,
          }}
          member={{
            id: member.id,
            name: booking.hostName || member.name,
            title: booking.hostTitle || member.title,
            duration: member.duration,
          }}
          token={token}
          location={process.env.CHURCH_LOCATION || "Church meetinghouse"}
          editable={
            booking.status === "confirmed" && booking.start > currentTime()
          }
          created={(await searchParams).created === "1"}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
