import { Lock } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function WizardSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2 sm:grid-cols-3">
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-16 rounded-xl" />
      </div>
      <Skeleton className="h-[560px] rounded-xl" />
    </div>
  );
}

export function NoEventPermission() {
  return (
    <EmptyState
      icon={<Lock className="size-5" />}
      title="You cannot create or edit events"
      description="Your role does not include the “Create and edit events” permission. Ask a Church Admin if you need it."
      action={
        <Button variant="outline" asChild>
          <Link href="/events">Back to events</Link>
        </Button>
      }
    />
  );
}
