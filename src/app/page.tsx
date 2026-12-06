import { MapPin, CalendarDays, UserRound } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { BookingForm } from "@/components/booking-form";
export const dynamic = "force-dynamic";
export default function Home() {
  const location = process.env.CHURCH_LOCATION || "Church meetinghouse";
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="page-shell flex flex-col gap-8 py-10 sm:py-14">
        <div className="flex flex-col gap-4">
          <p className="eyebrow">Meet with the presidency</p>
          <h1 className="display-title">Schedule an interview</h1>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <MapPin className="size-4" />
              {location}
            </span>
            <span className="flex items-center gap-2">
              <UserRound className="size-4" />
              One-on-one
            </span>
            <span className="flex items-center gap-2">
              <CalendarDays className="size-4" />
              Up to 60 days ahead
            </span>
          </div>
        </div>
        <BookingForm location={location} />
      </main>
      <SiteFooter />
    </div>
  );
}
