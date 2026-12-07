import { SiteHeader } from "@/components/site-header";
import { BookingForm } from "@/components/booking-form";
export const dynamic = "force-dynamic";
export default function Home() {
  const location = process.env.CHURCH_LOCATION || "142nd Ward Chapel";
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main
        id="main"
        className="page-shell flex flex-col gap-8 py-8 sm:gap-10 sm:py-12"
      >
        <h1 className="display-title">Schedule an interview</h1>
        <BookingForm location={location} />
      </main>
    </div>
  );
}
