import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { createTransitionService } from "@/lib/transitions";
import { authenticatedUser } from "@/lib/staff";
import { AppError } from "@/lib/errors";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { ErrorMessage } from "@/components/feedback";
import { Onboarding } from "@/components/onboarding";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Presidency onboarding",
  robots: { index: false, follow: false },
};
export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const identity = await authenticatedUser();
  if (!identity) redirect("/sign-in");
  const { id } = await params;
  const data = await createTransitionService(getDb())
    .onboarding(id, identity.id)
    .catch((e) => {
      if (e instanceof AppError) return e;
      throw e;
    });
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="page-shell flex flex-col gap-7 py-12">
        {data instanceof AppError ? (
          <ErrorMessage message={data.message} />
        ) : (
          <Onboarding initial={data} name={identity.name} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
