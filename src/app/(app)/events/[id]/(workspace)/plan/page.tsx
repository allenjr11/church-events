import { Calculator, ClipboardList, Pencil, PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { EmptyState } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { ASSUMPTION_SECTIONS, defaultAssumptions, plannedAttendance, readAssumptions } from "@/lib/events/assumptions";
import { getEvent } from "@/lib/events/data";
import { REQUIREMENT_BY_KEY, REQUIREMENT_GROUPS } from "@/lib/events/requirements";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Event plan" };

export default function EventPlanPage({ params }: PageProps<"/events/[id]/plan">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
      <Plan params={params} />
    </Suspense>
  );
}

async function Plan({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  const { id } = await params;
  const event = await getEvent(ctx.church.id, id);
  const assumptions = readAssumptions(event.assumptions, defaultAssumptions(ctx.church));
  const planned = plannedAttendance(
    {
      expectedAttendees: event.expected_attendees,
      invitedGuests: event.invited_guests,
      vipCount: event.vip_count,
      speakersCount: event.speakers_count,
      days: event.duration_days ?? 1,
    },
    assumptions,
  );
  const canEdit = can(ctx, "events.manage");
  const editLink = canEdit ? (
    <Button variant="outline" size="sm" asChild>
      <Link href={`/events/${event.id}/edit`}>
        <Pencil />
        Edit plan
      </Link>
    </Button>
  ) : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row items-start justify-between gap-3 border-b py-4">
          <div>
            <CardTitle>Requirements</CardTitle>
            <CardDescription>
              {event.requirements.length} item{event.requirements.length === 1 ? "" : "s"} for a planned attendance of{" "}
              {formatNumber(planned)} over {event.duration_days} day{event.duration_days === 1 ? "" : "s"}.
            </CardDescription>
          </div>
          {editLink}
        </CardHeader>
        {event.requirements.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Requirement</th>
                  <th className="px-3 py-2.5 text-right font-medium">Quantity</th>
                  <th className="px-5 py-2.5 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {event.requirements.map((r) => {
                  const def = REQUIREMENT_BY_KEY.get(r.key);
                  const Icon = def?.icon ?? ClipboardList;
                  return (
                    <tr key={r.id}>
                      <td className="px-5 py-3 align-top">
                        <span className="flex items-center gap-2 font-medium">
                          <Icon className="size-4 text-primary" />
                          {r.label}
                        </span>
                        <span className="ml-6 text-xs text-muted-foreground">
                          {r.is_custom ? "Custom requirement" : def ? REQUIREMENT_GROUPS[def.group] : ""}
                          {def?.shared ? " · shared church resource" : ""}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right align-top whitespace-nowrap tabular-nums">
                        {r.quantity === null ? (
                          <span className="text-muted-foreground">To be decided</span>
                        ) : (
                          <>
                            {formatNumber(Number(r.quantity))} <span className="text-muted-foreground">{r.unit}</span>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3 align-top text-xs text-muted-foreground">
                        {r.quantity_source === "calculated" && r.calculation ? (
                          <span className="flex items-start gap-1.5">
                            <Calculator className="mt-px size-3.5 shrink-0 text-primary" />
                            {r.calculation}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5">
                            <PenLine className="size-3.5" />
                            Entered by hand
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <CardContent className="py-6">
            <EmptyState
              icon={<ClipboardList className="size-5" />}
              title="No requirements yet"
              description="List what the event needs (food, chairs, sound…) so quantities can be planned."
              action={editLink}
            />
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assumptions</CardTitle>
          <CardDescription>Used to calculate quantities here and smart quantities on the Budget tab.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          {ASSUMPTION_SECTIONS.map((section) => (
            <div key={section.title} className="grid gap-1.5">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{section.title}</p>
              <dl className="grid gap-1">
                {section.fields.map((f) => (
                  <div key={f.key} className="flex items-baseline justify-between gap-3 text-sm">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="text-right font-medium tabular-nums">
                      {formatNumber(assumptions[f.key])}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">{f.unit}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          {event.contingency_pct === null && (
            <Badge variant="muted" className="w-fit">Using church default contingency</Badge>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
