import type { Metadata } from "next";
import { Suspense } from "react";

import { ChurchProfileForm } from "@/components/settings/church-profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import type { ChurchProfileInput } from "@/lib/validation/church";

export const metadata: Metadata = { title: "Church profile" };

export default function ChurchSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
      <ChurchSettings />
    </Suspense>
  );
}

async function ChurchSettings() {
  const ctx = await getChurchContext();
  const c = ctx.church;
  const defaults: ChurchProfileInput = {
    name: c.name,
    location: c.location ?? "",
    address: c.address ?? "",
    contactEmail: c.contactEmail ?? "",
    contactPhone: c.contactPhone ?? "",
    currency: c.currency as ChurchProfileInput["currency"],
    defaultContingencyPct: c.defaultContingencyPct,
    defaultReservePct: c.defaultReservePct,
  };

  return (
    <Card className="max-w-4xl">
      <CardHeader>
        <CardTitle>Church profile</CardTitle>
        <CardDescription>Shown on reports and used as defaults for new events and budgets.</CardDescription>
      </CardHeader>
      <CardContent>
        <ChurchProfileForm key={c.id} defaults={defaults} canEdit={can(ctx, "church.manage")} />
      </CardContent>
    </Card>
  );
}
