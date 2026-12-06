import Link from "next/link";
import { ArrowUpRight, Church } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
export function SiteHeader({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <header className="border-b border-border bg-card/70">
      <div className="page-shell flex min-h-22 items-center justify-between gap-4 py-5">
        <Link
          href="/"
          className="flex items-center gap-3"
          aria-label="Elders Quorum home"
        >
          <span className="flex size-11 items-center justify-center rounded-full border border-border text-primary">
            <Church className="size-5" strokeWidth={1.3} />
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="whitespace-nowrap font-serif text-base sm:text-lg">
              Elders Quorum
            </span>
            <span className="text-[9px] uppercase tracking-[0.12em] sm:text-[10px] sm:tracking-[0.2em] text-muted-foreground">
              Interview scheduling
            </span>
          </span>
        </Link>
        <Link
          href={dashboard ? "/" : "/dashboard"}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {dashboard ? (
            "Booking page"
          ) : (
            <>
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Presidency sign in</span>
            </>
          )}
          <ArrowUpRight data-icon="inline-end" />
        </Link>
      </div>
    </header>
  );
}
export function SiteFooter() {
  return (
    <footer className="page-shell mt-auto flex flex-wrap items-center justify-between gap-3 py-8 text-xs text-muted-foreground">
      <span>Elders Quorum interviews</span>
      <span>All times shown in Mountain Time</span>
    </footer>
  );
}
