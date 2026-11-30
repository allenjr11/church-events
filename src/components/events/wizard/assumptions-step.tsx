"use client";

import { Calculator, PenLine, RotateCcw } from "lucide-react";
import { Controller, useFormContext, useWatch } from "react-hook-form";

import { Field } from "@/components/form/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ASSUMPTION_SECTIONS, defaultAssumptions, plannedAttendance, readAssumptions } from "@/lib/events/assumptions";
import type { Conflict } from "@/lib/events/conflicts";
import type { FormOptions } from "@/lib/events/data";
import { CALCULATED_KEYS, eventDays, headcountOf } from "@/lib/events/form";
import { formatDateRange, formatNumber } from "@/lib/format";
import { eventTypeLabel, PRIORITY_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { EventFormInput } from "@/lib/validation/event";
import { ConflictList } from "../conflict-list";

export function AssumptionsStep({
  mode,
  options,
  conflicts,
}: {
  mode: "create" | "edit";
  options: FormOptions;
  conflicts: Conflict[] | null;
}) {
  const form = useFormContext<EventFormInput>();
  const values = useWatch({ control: form.control }) as EventFormInput;
  const errors = form.formState.errors;
  const assumptions = readAssumptions(values.assumptions, defaultAssumptions({ defaultContingencyPct: 0, defaultReservePct: 0 }));
  const headcount = headcountOf(values);
  const planned = plannedAttendance(headcount, assumptions);
  const days = eventDays(values.startDate, values.endDate);
  const organizer = options.members.find((m) => m.id === values.organizerId)?.name;
  const department = options.departments.find((d) => d.id === values.departmentId)?.name;
  const template = options.templates.find((t) => t.id === values.templateId)?.name;

  return (
    <>
      <div>
        <h2 className="text-base font-semibold">Planning assumptions</h2>
        <p className="text-sm text-muted-foreground">
          These drive the calculated quantities below and the budget’s smart quantities. Defaults come from your church settings
          {template ? ` and the “${template}” template` : ""}; change anything that does not fit.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {ASSUMPTION_SECTIONS.map((section) => (
          <fieldset key={section.title} className="grid content-start gap-3 rounded-xl border p-4">
            <legend className="px-1 text-sm font-semibold">{section.title}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {section.fields.map((f) => {
                const error = errors.assumptions?.[f.key]?.message;
                const id = `assumptions.${f.key}`;
                return (
                  <Field key={f.key} id={id} label={`${f.label} (${f.unit})`} error={error} hint={f.hint}>
                    <Input
                      id={id}
                      type="number"
                      min={0}
                      max={f.max}
                      step={f.step}
                      aria-invalid={Boolean(error)}
                      {...form.register(`assumptions.${f.key}`, { valueAsNumber: true })}
                    />
                  </Field>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>

      <section className="grid gap-3 border-t pt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Requirement quantities</h3>
            <p className="text-xs text-muted-foreground">
              Planned attendance: <strong className="text-foreground">{formatNumber(planned)}</strong> over{" "}
              {days === 1 ? "1 day" : `${days} days`}. Edit any quantity to override the calculation.
            </p>
          </div>
        </div>
        {values.requirements.length ? (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Requirement</th>
                  <th className="w-36 px-3 py-2 font-medium">Quantity</th>
                  <th className="px-3 py-2 font-medium">How it was worked out</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {values.requirements.map((r, i) => (
                  <RequirementRow key={r.key} index={i} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            No requirements selected. Go back a step to add some, or continue without.
          </p>
        )}
      </section>

      <section className="grid gap-4 border-t pt-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="grid content-start gap-3">
          <h3 className="text-sm font-semibold">Review</h3>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Summary label="Event" value={values.name || "—"} />
            <Summary label="Type" value={eventTypeLabel(values.eventType, values.customTypeLabel)} />
            <Summary
              label="Dates"
              value={
                /^\d{4}-\d{2}-\d{2}$/.test(values.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(values.endDate) && values.endDate >= values.startDate
                  ? `${formatDateRange(values.startDate, values.endDate)}${values.startTime ? `, ${values.startTime}${values.endTime ? `–${values.endTime}` : ""}` : ""}`
                  : "—"
              }
            />
            <Summary label="Venue" value={values.location || "Not set"} />
            <Summary label="Organizer" value={organizer ?? "Not assigned"} />
            <Summary label="Lead department" value={department ?? "None"} />
            <Summary
              label="Attendance"
              value={`${formatNumber(headcount.expectedAttendees)} expected, ${formatNumber(headcount.invitedGuests)} guests`}
            />
            <Summary label="Priority" value={PRIORITY_LABELS[values.priority]} />
          </dl>
          {conflicts && conflicts.length > 0 && (
            <div className="grid gap-2">
              <p className="text-xs font-medium text-muted-foreground">Calendar clashes</p>
              <ConflictList conflicts={conflicts} selfId={conflicts[0].eventIds[0]} />
            </div>
          )}
        </div>
        {mode === "create" && (
          <fieldset className="grid content-start gap-2 rounded-xl border p-4">
            <legend className="px-1 text-sm font-semibold">Save as</legend>
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <div role="radiogroup" aria-label="Initial status" className="grid gap-2">
                  {(
                    [
                      ["draft", "Draft", "Only an idea so far. Keep refining before planning starts."],
                      ["planning", "Planning", "Confirmed to go ahead. The team can start planning."],
                    ] as const
                  ).map(([value, title, text]) => (
                    <label
                      key={value}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5",
                        field.value === value ? "border-primary/50 bg-accent/50" : "hover:bg-muted/50",
                      )}
                    >
                      <input
                        type="radio"
                        name="status"
                        value={value}
                        checked={field.value === value}
                        onChange={() => field.onChange(value)}
                        className="mt-1 accent-[var(--primary)]"
                      />
                      <span>
                        <span className="block text-sm font-medium">{title}</span>
                        <span className="block text-xs text-muted-foreground">{text}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            />
          </fieldset>
        )}
      </section>
    </>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-dashed py-1.5 sm:block sm:border-0 sm:py-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium sm:text-left">{value}</dd>
    </div>
  );
}

function RequirementRow({ index }: { index: number }) {
  const form = useFormContext<EventFormInput>();
  const r = useWatch({ control: form.control, name: `requirements.${index}` });
  const error = form.formState.errors.requirements?.[index]?.quantity?.message;
  const calculable = CALCULATED_KEYS.has(r.key);
  const id = `requirements.${index}.quantity`;

  return (
    <tr>
      <td className="px-3 py-2.5 align-top">
        <span className="font-medium">{r.label}</span>
        {r.isCustom && <Badge variant="muted" className="ml-2">Custom</Badge>}
      </td>
      <td className="px-3 py-2 align-top">
        <div className="flex items-center gap-1.5">
          <Controller
            control={form.control}
            name={`requirements.${index}.quantity`}
            render={({ field }) => (
              <Input
                id={id}
                type="number"
                min={0}
                step="any"
                className="h-8 w-24"
                aria-label={`${r.label} quantity`}
                aria-invalid={Boolean(error)}
                value={field.value ?? ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  field.onChange(raw === "" ? null : Number(raw));
                  form.setValue(`requirements.${index}.quantitySource`, "manual");
                  form.setValue(`requirements.${index}.calculation`, null);
                }}
              />
            )}
          />
          <span className="text-xs text-muted-foreground">{r.unit}</span>
        </div>
        {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      </td>
      <td className="px-3 py-2.5 align-top text-xs text-muted-foreground">
        {r.quantitySource === "calculated" && r.calculation ? (
          <span className="flex items-start gap-1.5">
            <Calculator className="mt-px size-3.5 shrink-0 text-primary" />
            <span>{r.calculation}</span>
          </span>
        ) : r.quantitySource === "calculated" ? (
          <span>Set the transport assumptions above to calculate vehicles.</span>
        ) : (
          <span className="flex flex-wrap items-center gap-1.5">
            <PenLine className="size-3.5 shrink-0" />
            {r.quantity === null ? "Enter a quantity, or leave blank to decide later." : "Entered by hand."}
            {calculable && (
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto px-0"
                onClick={() => form.setValue(`requirements.${index}.quantitySource`, "calculated")}
              >
                <RotateCcw />
                Use calculated
              </Button>
            )}
          </span>
        )}
      </td>
    </tr>
  );
}
