import { getDb } from "@/db";
import { createTransitionService } from "@/lib/transitions";
import { authenticatedUser } from "@/lib/staff";
import { AppError } from "@/lib/errors";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import { InvitationClaim } from "@/components/invitation-claim";
import { ErrorMessage } from "@/components/feedback";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Presidency invitation",
  robots: { index: false, follow: false },
};
export default async function InvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await createTransitionService(getDb())
    .preview(token)
    .catch((e) => {
      if (e instanceof AppError) return e;
      throw e;
    });
  const identity = await authenticatedUser();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="page-shell py-12">
        {result instanceof AppError ? (
          <ErrorMessage message={result.message} />
        ) : (
          <InvitationClaim
            token={token}
            invite={result}
            signedInEmail={identity?.email || null}
          />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
