import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { BellOff } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { MarkAllReadButton, MarkReadButton } from "@/components/notifications/mark-read-buttons";
import { EmptyState, PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getChurchContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      }
    >
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const ctx = await getChurchContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, created_at, read_at")
    .eq("user_id", ctx.user.id)
    .eq("church_id", ctx.church.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  const unread = data.filter((n) => !n.read_at).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread in ${ctx.church.name}` : `You are all caught up in ${ctx.church.name}.`}
        actions={unread > 0 ? <MarkAllReadButton /> : null}
      />
      {data.length ? (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {data.map((n) => (
              <li key={n.id} className={cn("flex items-start gap-3 px-5 py-4", !n.read_at && "bg-accent/30")}>
                <span
                  aria-hidden
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")}
                />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", n.read_at ? "text-foreground/80" : "font-medium text-foreground")}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDistanceToNowStrict(parseISO(n.created_at), { addSuffix: true })}
                  </p>
                </div>
                {!n.read_at && <MarkReadButton id={n.id} />}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          icon={<BellOff className="size-5" />}
          title="No notifications"
          description="Deadline reminders, approval requests and budget alerts will appear here."
        />
      )}
    </>
  );
}
