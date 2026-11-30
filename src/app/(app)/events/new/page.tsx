import type { Metadata } from "next";
import { Suspense } from "react";

import { NoEventPermission, WizardSkeleton } from "@/components/events/wizard/wizard-page-parts";
import { EventWizard } from "@/components/events/wizard/event-wizard";
import { PageHeader } from "@/components/shell/page-header";
import { can, getChurchContext } from "@/lib/auth/context";
import { loadFormOptions } from "@/lib/events/data";
import { applyTemplate, emptyEventInput } from "@/lib/events/form";
import { todayIn } from "@/lib/format";

export const metadata: Metadata = { title: "New event" };

export default function NewEventPage({ searchParams }: PageProps<"/events/new">) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="New event" description="Three short steps: the details, what it needs, and the planning assumptions." />
      <Suspense fallback={<WizardSkeleton />}>
        <NewEvent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewEvent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await getChurchContext();
  if (!can(ctx, "events.manage")) return <NoEventPermission />;

  const params = await searchParams;
  const options = await loadFormOptions(ctx);
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : todayIn(ctx.church.timezone);
  const church = { defaultReservePct: ctx.church.defaultReservePct, defaultContingencyPct: ctx.church.defaultContingencyPct };
  let defaults = emptyEventInput(church, date);
  const template = options.templates.find((t) => t.id === params.template);
  if (template) defaults = applyTemplate(template, defaults, church);

  return <EventWizard mode="create" defaults={defaults} options={options} church={church} />;
}
