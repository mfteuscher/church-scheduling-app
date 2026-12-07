import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
export function SiteHeader({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <header className="border-b border-border bg-card">
      <div className="page-shell flex min-h-20 items-center justify-between gap-4 py-4">
        <Link
          href="/"
          className="flex items-center gap-3 no-underline"
          aria-label="Elders Quorum home"
        >
          <span className="flex flex-col gap-0.5">
            <span className="font-serif text-base font-normal leading-tight sm:text-lg">
              Elders Quorum
            </span>
            <span className="text-xs text-muted-foreground sm:text-sm">
              Interview scheduling
            </span>
          </span>
        </Link>
        <Link
          href={dashboard ? "/" : "/dashboard"}
          className={buttonVariants({ variant: "outline", size: "default" })}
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
