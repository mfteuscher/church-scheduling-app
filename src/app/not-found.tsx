import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="page-shell flex flex-col items-center gap-5 py-24 text-center"
      >
        <h1 className="display-title">Page not found</h1>
        <p className="text-muted-foreground">
          Check your link, or contact the presidency for help.
        </p>
        <Link href="/" className={buttonVariants()}>
          Schedule an interview
        </Link>
      </main>
    </>
  );
}
