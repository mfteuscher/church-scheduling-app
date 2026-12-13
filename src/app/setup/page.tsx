import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { authConfigured } from "@/lib/auth";
import { installationOpen } from "@/lib/installation";
import { SetupForm } from "./setup-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Set up interview scheduling",
  robots: { index: false, follow: false },
};

export default async function SetupPage() {
  if (!authConfigured() || !(await installationOpen(getDb()))) {
    redirect("/sign-in");
  }
  return (
    <main id="main" className="page-shell py-12 sm:py-20">
      <div className="bg-card border-border mx-auto max-w-md rounded-xl border p-6 sm:p-8">
        <h1 className="section-title mb-6">Set up interview scheduling</h1>
        <SetupForm />
      </div>
    </main>
  );
}
