import type { Metadata } from "next";
import { Suspense } from "react";

import { CustomTypeForm, DeleteCustomTypeButton } from "@/components/settings/event-type-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Event types" };

export default function EventTypesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
      <EventTypes />
    </Suspense>
  );
}

async function EventTypes() {
  const ctx = await getChurchContext();
  const manage = can(ctx, "events.manage");
  const supabase = await createClient();
  const [{ data: types, error }, { data: customEvents }] = await Promise.all([
    supabase.from("custom_event_types").select("id, name, description").eq("church_id", ctx.church.id).order("name"),
    supabase.from("events").select("custom_type_label").eq("church_id", ctx.church.id).eq("event_type", "custom"),
  ]);
  if (error) throw new Error(error.message);

  const usage = new Map<string, number>();
  for (const e of customEvents ?? []) {
    const key = (e.custom_type_label ?? "").toLowerCase();
    usage.set(key, (usage.get(key) ?? 0) + 1);
  }
  const builtIn = Object.entries(EVENT_TYPE_LABELS).filter(([k]) => k !== "custom");

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="grid gap-6">
        <Card data-testid="custom-types">
          <CardHeader>
            <CardTitle>Your event types</CardTitle>
            <CardDescription>Types your church added. They appear alongside the built-in types when creating an event.</CardDescription>
          </CardHeader>
          <CardContent>
            {types.length ? (
              <ul className="divide-y rounded-lg border">
                {types.map((t) => {
                  const used = usage.get(t.name.toLowerCase()) ?? 0;
                  return (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{t.name}</p>
                        {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {used} event{used === 1 ? "" : "s"}
                      </span>
                      {manage && <DeleteCustomTypeButton id={t.id} name={t.name} used={used} />}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No custom types yet. Add one here, or choose “New custom type…” while creating an event.
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Built-in types</CardTitle>
            <CardDescription>Always available to every church.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {builtIn.map(([key, label]) => (
              <Badge key={key} variant="secondary">
                {label}
              </Badge>
            ))}
          </CardContent>
        </Card>
      </div>
      {manage ? (
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Add an event type</CardTitle>
            <CardDescription>For events your church runs regularly that are not in the built-in list.</CardDescription>
          </CardHeader>
          <CardContent>
            <CustomTypeForm />
          </CardContent>
        </Card>
      ) : (
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>View only</CardTitle>
            <CardDescription>Your role cannot manage event types. Ask an administrator or event coordinator.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
