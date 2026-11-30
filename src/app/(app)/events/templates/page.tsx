import { CalendarDays, Clock, LayoutTemplate, ListChecks, Package } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { TemplateMenu, TemplatePreview } from "@/components/events/template-controls";
import { EmptyState, PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext, type ChurchContext } from "@/lib/auth/context";
import { ASSUMPTION_SECTIONS } from "@/lib/events/assumptions";
import { loadTemplates } from "@/lib/events/data";
import { requirementLabel } from "@/lib/events/requirements";
import { formatOffset, templateAssumptions, type EventTemplate } from "@/lib/events/templates";
import { timeRange } from "@/lib/format";
import { eventTypeLabel, PRIORITY_LABELS } from "@/lib/labels";

export const metadata: Metadata = { title: "Event templates" };

export default function TemplatesPage() {
  return (
    <>
      <PageHeader
        title="Event templates"
        description="Start an event with requirements, assumptions, departments, budget categories and a task timeline already filled in."
        actions={
          <Button variant="outline" asChild>
            <Link href="/events">Back to events</Link>
          </Button>
        }
      />
      <Suspense fallback={<TemplatesSkeleton />}>
        <Templates />
      </Suspense>
    </>
  );
}

async function Templates() {
  const ctx = await getChurchContext();
  const templates = await loadTemplates(ctx);
  const own = templates.filter((t) => !t.isSystem);
  const system = templates.filter((t) => t.isSystem);
  const manage = can(ctx, "events.manage");

  return (
    <div className="grid gap-8">
      <section className="grid gap-3" data-testid="church-templates">
        <div>
          <h2 className="text-base font-semibold">{ctx.church.name} templates</h2>
          <p className="text-sm text-muted-foreground">Saved from your own events. Open an event and choose “Save as template”.</p>
        </div>
        {own.length ? (
          <TemplateGrid templates={own} ctx={ctx} manage={manage} />
        ) : (
          <EmptyState
            icon={<LayoutTemplate className="size-5" />}
            title="No church templates yet"
            description="When an event goes well, save it as a template from its More menu so the next one starts from the same plan."
          />
        )}
      </section>
      <section className="grid gap-3" data-testid="system-templates">
        <div>
          <h2 className="text-base font-semibold">Ready-made templates</h2>
          <p className="text-sm text-muted-foreground">Common church events with typical requirements and planning assumptions.</p>
        </div>
        <TemplateGrid templates={system} ctx={ctx} manage={manage} />
      </section>
    </div>
  );
}

function TemplateGrid({ templates, ctx, manage }: { templates: EventTemplate[]; ctx: ChurchContext; manage: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {templates.map((t) => (
        <TemplateCard key={t.id} template={t} ctx={ctx} manage={manage} />
      ))}
    </div>
  );
}

function TemplateCard({ template: t, ctx, manage }: { template: EventTemplate; ctx: ChurchContext; manage: boolean }) {
  const d = t.config.defaults;
  const requirements = t.config.requirements.length + t.config.customRequirements.length;
  const type = eventTypeLabel(t.eventType, t.config.customTypeLabel);
  const useButton = manage ? (
    <Button size="sm" asChild>
      <Link href={`/events/new?template=${t.id}`}>Use template</Link>
    </Button>
  ) : null;

  return (
    <Card className="gap-3" data-testid="template-card">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="truncate">{t.name}</CardTitle>
            <CardDescription>{type}</CardDescription>
          </div>
          {!t.isSystem && manage && <TemplateMenu id={t.id} name={t.name} description={t.description} />}
        </div>
      </CardHeader>
      <CardContent className="grid flex-1 gap-3 text-sm">
        {t.description && <p className="line-clamp-2 text-muted-foreground">{t.description}</p>}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <Stat icon={<CalendarDays className="size-3.5" />} label={`${d.durationDays ?? 1} day${(d.durationDays ?? 1) === 1 ? "" : "s"}`} />
          <Stat icon={<Clock className="size-3.5" />} label={timeRange(d.startTime ?? null, d.endTime ?? null) ?? "No set time"} />
          <Stat icon={<Package className="size-3.5" />} label={`${requirements} requirement${requirements === 1 ? "" : "s"}`} />
          <Stat icon={<ListChecks className="size-3.5" />} label={`${t.config.tasks.length} task${t.config.tasks.length === 1 ? "" : "s"}`} />
        </dl>
      </CardContent>
      <CardFooter className="gap-2">
        <TemplatePreview name={t.name} description={`${type}${t.description ? ` · ${t.description}` : ""}`} footer={useButton}>
          <TemplateDetails template={t} currency={ctx.church.currency} />
        </TemplatePreview>
        {useButton}
      </CardFooter>
    </Card>
  );
}

function Stat({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      {icon}
      <span className="truncate">{label}</span>
    </div>
  );
}

function TemplateDetails({ template: t, currency }: { template: EventTemplate; currency: string }) {
  const d = t.config.defaults;
  const assumptions = templateAssumptions(t.config);
  const assumptionRows = ASSUMPTION_SECTIONS.flatMap((s) => s.fields).filter((f) => assumptions[f.key] !== undefined);

  return (
    <div className="grid gap-5 text-sm" data-testid="template-details">
      <Section title="Defaults">
        <ul className="grid gap-1 text-muted-foreground sm:grid-cols-2">
          <li>Duration: {d.durationDays ?? 1} day(s)</li>
          <li>Time: {timeRange(d.startTime ?? null, d.endTime ?? null) ?? "Not set"}</li>
          {d.priority && <li>Priority: {PRIORITY_LABELS[d.priority]}</li>}
          {d.expectedAttendees !== undefined && <li>Expected attendees: {d.expectedAttendees}</li>}
          {d.location && <li>Venue: {d.location}</li>}
          {d.departmentName && <li>Department: {d.departmentName}</li>}
        </ul>
      </Section>
      <Section title="Requirements">
        {t.config.requirements.length + t.config.customRequirements.length ? (
          <div className="flex flex-wrap gap-1.5">
            {t.config.requirements.map((k) => (
              <Badge key={k} variant="secondary">
                {requirementLabel(k)}
              </Badge>
            ))}
            {t.config.customRequirements.map((r) => (
              <Badge key={r.label} variant="outline">
                {r.label}
              </Badge>
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </Section>
      <Section title="Planning assumptions">
        {assumptionRows.length ? (
          <ul className="grid gap-1 text-muted-foreground sm:grid-cols-2">
            {assumptionRows.map((f) => (
              <li key={f.key}>
                {f.label}: <span className="text-foreground">{assumptions[f.key]}</span> {f.unit}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Uses your church&apos;s default assumptions.</p>
        )}
      </Section>
      <div className="grid gap-5 sm:grid-cols-2">
        <Section title="Departments">
          {t.config.departments.length ? <p className="text-muted-foreground">{t.config.departments.join(", ")}</p> : <Empty />}
        </Section>
        <Section title={`Budget categories (${currency})`}>
          {t.config.budgetCategories.length ? <p className="text-muted-foreground">{t.config.budgetCategories.join(", ")}</p> : <Empty />}
        </Section>
      </div>
      <Section title="Task timeline">
        {t.config.tasks.length ? (
          <ol className="divide-y rounded-lg border">
            {[...t.config.tasks]
              .sort((a, b) => a.offsetDays - b.offsetDays)
              .map((task, i) => (
                <li key={`${task.title}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span>
                    {task.title}
                    {task.department && <span className="text-xs text-muted-foreground"> · {task.department}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{formatOffset(task.offsetDays)}</span>
                </li>
              ))}
          </ol>
        ) : (
          <Empty />
        )}
        <p className="mt-1.5 text-xs text-muted-foreground">Tasks are created on the event once task management arrives in stage 4.</p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

const Empty = () => <p className="text-muted-foreground">None</p>;

function TemplatesSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-52 rounded-xl" />
      ))}
    </div>
  );
}
