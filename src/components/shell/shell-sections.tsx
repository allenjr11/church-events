import { Bell } from "lucide-react";
import Link from "next/link";

import { Skeleton } from "@/components/ui/skeleton";
import { getChurchContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { ChurchSwitcher } from "./church-switcher";
import { UserMenu } from "./user-menu";

export async function ChurchSwitcherSection() {
  const ctx = await getChurchContext();
  return (
    <ChurchSwitcher
      activeChurchId={ctx.church.id}
      activeChurchName={ctx.church.name}
      roleName={ctx.role.name}
      memberships={ctx.memberships}
    />
  );
}

export async function UserSection({ compact = false }: { compact?: boolean }) {
  const ctx = await getChurchContext();
  return <UserMenu name={ctx.user.fullName} email={ctx.user.email} compact={compact} />;
}

export async function NotificationBell() {
  const ctx = await getChurchContext();
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", ctx.user.id)
    .eq("church_id", ctx.church.id)
    .is("read_at", null);
  const unread = count ?? 0;

  return (
    <Link
      href="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className="relative inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Bell className="size-[1.1rem]" />
      {unread > 0 && (
        <span className="absolute top-1 right-1 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.6rem] leading-4 font-semibold text-primary-foreground">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export function SectionSkeleton() {
  return (
    <div className="flex items-center gap-3 p-2">
      <Skeleton className="size-9 rounded-xl" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}
