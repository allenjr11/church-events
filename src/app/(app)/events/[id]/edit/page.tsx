import type { Metadata } from "next";
import { Suspense } from "react";

import { EventWizard } from "@/components/events/wizard/event-wizard";
import { NoEventPermission, WizardSkeleton } from "@/components/events/wizard/wizard-page-parts";
import { PageHeader } from "@/components/shell/page-header";
import { can, getChurchContext } from "@/lib/auth/context";
import { getEvent, loadFormOptions } from "@/lib/events/data";
import { eventToFormInput } from "@/lib/events/form";

export const metadata: Metadata = { title: "Edit event" };

export default function EditEventPage({ params }: PageProps<"/events/[id]/edit">) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Edit event" description="Update the details, requirements and assumptions. Status is changed from the event page." />
      <Suspense fallback={<WizardSkeleton />}>
        <EditEvent params={params} />
      </Suspense>
    </div>
  );
}

async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  if (!can(ctx, "events.manage")) return <NoEventPermission />;
  const { id } = await params;
  const [event, options] = await Promise.all([getEvent(ctx.church.id, id), loadFormOptions(ctx)]);
  const church = { defaultReservePct: ctx.church.defaultReservePct, defaultContingencyPct: ctx.church.defaultContingencyPct };

  return (
    <EventWizard
      key={event.updated_at}
      mode="edit"
      eventId={event.id}
      defaults={eventToFormInput(event, church)}
      options={options}
      church={church}
    />
  );
}
