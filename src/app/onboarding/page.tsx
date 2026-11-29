import { MailCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { Logo } from "@/components/brand/logo";
import { CreateChurchForm } from "@/components/church/create-church-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionContext } from "@/lib/auth/context";

export const metadata: Metadata = { title: "Set up your church" };

export default function OnboardingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <Logo />
        <SignOutButton variant="ghost" />
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16">
        <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
          <Onboarding />
        </Suspense>
      </main>
    </div>
  );
}

async function Onboarding() {
  const ctx = await getSessionContext();
  const firstName = ctx.user.fullName.split(" ")[0];

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl font-semibold sm:text-3xl">Welcome, {firstName}</h1>
        <p className="text-muted-foreground">
          {ctx.memberships.length
            ? "Create another church workspace, or go back to your dashboard."
            : "Create a workspace for your church. You will be its Church Admin and can invite your team."}
        </p>
        {ctx.memberships.length > 0 && (
          <Link href="/dashboard" className="text-sm font-medium text-primary hover:underline">
            Back to dashboard
          </Link>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Create a church workspace</CardTitle>
            <CardDescription>Details can be edited later in Settings.</CardDescription>
          </CardHeader>
          <CardContent>
            <CreateChurchForm />
          </CardContent>
        </Card>
        <Card className="h-fit bg-accent/40">
          <CardHeader>
            <span className="mb-2 inline-flex size-9 items-center justify-center rounded-lg bg-card text-primary shadow-card">
              <MailCheck className="size-4.5" />
            </span>
            <CardTitle>Joining an existing church?</CardTitle>
            <CardDescription className="leading-relaxed">
              Ask your Church Admin to invite <span className="font-medium text-foreground">{ctx.user.email}</span>{" "}
              from Settings → Members. Once they do, sign in again and you will land in their workspace.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
