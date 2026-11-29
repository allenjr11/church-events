import type { Metadata } from "next";
import { Suspense } from "react";

import { ProfileForm } from "@/components/settings/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getChurchContext } from "@/lib/auth/context";

export const metadata: Metadata = { title: "My profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 max-w-2xl rounded-xl" />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const ctx = await getChurchContext();
  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>My profile</CardTitle>
        <CardDescription>How you appear to other members of your churches.</CardDescription>
      </CardHeader>
      <CardContent>
        <ProfileForm email={ctx.user.email} defaults={{ fullName: ctx.user.fullName, phone: ctx.user.phone ?? "" }} />
      </CardContent>
    </Card>
  );
}
