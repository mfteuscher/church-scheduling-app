import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { currentStaff, authenticatedUser } from "@/lib/staff";
import { authConfigured, googleConfigured } from "@/lib/auth";
import { SignInButton, PasswordSignIn } from "@/components/sign-in-button";
import { SiteHeader, SiteFooter } from "@/components/site-header";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const next = (await searchParams).next;
  const returnTo =
    next && /^\/invite\/[A-Za-z0-9_-]{43}$/.test(next) ? next : "/dashboard";
  if (
    (returnTo !== "/dashboard" && (await authenticatedUser())) ||
    (await currentStaff())
  )
    redirect(returnTo);
  const configured = authConfigured();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main
        id="main"
        className="page-shell flex flex-1 items-start justify-center py-16 sm:py-24"
      >
        <Card className="w-full max-w-md [--card-spacing:--spacing(7)]">
          <CardHeader>
            <ShieldCheck
              className="mb-4 size-8 text-primary"
              strokeWidth={1.3}
            />
            <CardTitle>
              <h1 className="section-title">Presidency & admin access</h1>
            </CardTitle>
            <CardDescription>
              Sign in to manage interviews and availability.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {(await searchParams).error && (
              <Alert variant="destructive">
                <AlertTitle>Unable to sign in</AlertTitle>
                <AlertDescription>
                  Use an approved presidency or administrator account.
                </AlertDescription>
              </Alert>
            )}
            {!configured && (
              <Alert>
                <AlertTitle>Sign-in isn’t available yet</AlertTitle>
                <AlertDescription>
                  The administrator needs to finish setting up access.
                </AlertDescription>
              </Alert>
            )}
            <PasswordSignIn enabled={configured} returnTo={returnTo} />
            {googleConfigured() && <SignInButton enabled={configured} />}
          </CardContent>
        </Card>
      </main>
      <SiteFooter />
    </div>
  );
}
