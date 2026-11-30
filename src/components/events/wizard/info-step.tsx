"use client";

import { LayoutTemplate, Loader2 } from "lucide-react";
import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Conflict } from "@/lib/events/conflicts";
import type { FormOptions } from "@/lib/events/data";
import { applyTemplate, eventDays, type ChurchDefaults } from "@/lib/events/form";
import { EVENT_TYPE_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { EVENT_TYPES, PRIORITIES, type EventFormInput } from "@/lib/validation/event";
import { ConflictList } from "../conflict-list";

const NONE = "__none";
const NEW_CUSTOM = "custom:__new";
const BUILT_IN_TYPES = EVENT_TYPES.filter((t) => t !== "custom");

export function InfoStep({
  mode,
  options,
  church,
  conflicts,
}: {
  mode: "create" | "edit";
  options: FormOptions;
  church: ChurchDefaults;
  conflicts: Conflict[] | null;
}) {
  const form = useFormContext<EventFormInput>();
  const { errors } = form.formState;
  const [eventType, customLabel, startDate, endDate, templateId] = useWatch({
    control: form.control,
    name: ["eventType", "customTypeLabel", "startDate", "endDate", "templateId"],
  });
  const knownCustom = options.customTypes.some((t) => t.name.toLowerCase() === customLabel.trim().toLowerCase());
  const [newCustom, setNewCustom] = useState(eventType === "custom" && !knownCustom);
  const typeValue = eventType !== "custom" ? eventType : newCustom || !knownCustom ? NEW_CUSTOM : `custom:${customLabel}`;
  const days = eventDays(startDate, endDate);
  const err = (key: keyof EventFormInput) => errors[key]?.message as string | undefined;

  const systemTemplates = options.templates.filter((t) => t.isSystem);
  const churchTemplates = options.templates.filter((t) => !t.isSystem);

  const chooseTemplate = (id: string) => {
    if (id === NONE) {
      form.setValue("templateId", null);
      return;
    }
    const template = options.templates.find((t) => t.id === id);
    if (!template) return;
    const next = applyTemplate(template, form.getValues(), church);
    form.reset(next, { keepDefaultValues: true });
    setNewCustom(next.eventType === "custom" && !options.customTypes.some((t) => t.name === next.customTypeLabel));
    toast.success(`Applied “${template.name}”: type, timing, requirements and assumptions are filled in.`);
  };

  const chooseType = (value: string) => {
    if (value === NEW_CUSTOM) {
      setNewCustom(true);
      form.setValue("eventType", "custom", { shouldValidate: false });
      form.setValue("customTypeLabel", "");
    } else if (value.startsWith("custom:")) {
      setNewCustom(false);
      form.setValue("eventType", "custom");
      form.setValue("customTypeLabel", value.slice("custom:".length), { shouldValidate: true });
    } else {
      setNewCustom(false);
      form.setValue("eventType", value as EventFormInput["eventType"], { shouldValidate: true });
      form.setValue("customTypeLabel", "");
    }
  };

  return (
    <>
      {mode === "create" && (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed bg-accent/30 p-4 sm:flex-row sm:items-center">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
            <LayoutTemplate className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Start from a template</p>
            <p className="text-xs text-muted-foreground">
              Fills in the type, timing, requirements and per-person assumptions. Everything stays editable.
            </p>
          </div>
          <Select value={templateId ?? NONE} onValueChange={chooseTemplate}>
            <SelectTrigger className="w-full sm:w-64" aria-label="Template">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Blank event</SelectItem>
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Standard templates</SelectLabel>
                {systemTemplates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectGroup>
              {churchTemplates.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Your church&apos;s templates</SelectLabel>
                  {churchTemplates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <Field id="name" label="Event name" error={err("name")} className="md:col-span-2">
          <Input id="name" placeholder="e.g. Youth Conference 2027" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
        </Field>
        <Field id="eventType" label="Event type" error={err("eventType")}>
          <Select value={typeValue} onValueChange={chooseType}>
            <SelectTrigger id="eventType" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BUILT_IN_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {EVENT_TYPE_LABELS[t]}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectGroup>
                <SelectLabel>Custom types</SelectLabel>
                {options.customTypes.map((t) => (
                  <SelectItem key={t.id} value={`custom:${t.name}`}>
                    {t.name}
                  </SelectItem>
                ))}
                <SelectItem value={NEW_CUSTOM}>New custom type…</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
        {typeValue === NEW_CUSTOM && (
          <Field
            id="customTypeLabel"
            label="Custom type name"
            error={err("customTypeLabel")}
            hint="Saved to your church's event types for next time."
          >
            <Input
              id="customTypeLabel"
              placeholder="e.g. Fellowship breakfast"
              aria-invalid={Boolean(errors.customTypeLabel)}
              {...form.register("customTypeLabel")}
            />
          </Field>
        )}
        <Field id="priority" label="Priority" error={err("priority")}>
          <PrioritySelect />
        </Field>
        <Field id="theme" label="Theme" error={err("theme")} hint="Optional, e.g. a scripture or slogan.">
          <Input id="theme" {...form.register("theme")} />
        </Field>
        <Field id="description" label="Description" error={err("description")} className="md:col-span-2">
          <Textarea id="description" rows={3} placeholder="Purpose, audience and anything the team should know." {...form.register("description")} />
        </Field>
      </section>

      <section className="grid gap-4 border-t pt-6 md:grid-cols-4">
        <h3 className="text-sm font-semibold md:col-span-4">When and where</h3>
        <Field id="startDate" label="Start date" error={err("startDate")}>
          <Input id="startDate" type="date" aria-invalid={Boolean(errors.startDate)} {...form.register("startDate")} />
        </Field>
        <Field id="endDate" label="End date" error={err("endDate")} hint={days > 1 ? `${days} days` : "Single day"}>
          <Input id="endDate" type="date" min={startDate} aria-invalid={Boolean(errors.endDate)} {...form.register("endDate")} />
        </Field>
        <Field id="startTime" label="Start time" error={err("startTime")} hint="Optional">
          <Input id="startTime" type="time" {...form.register("startTime")} />
        </Field>
        <Field id="endTime" label="End time" error={err("endTime")} hint="Daily end time, or the next morning for overnight events">
          <Input id="endTime" type="time" aria-invalid={Boolean(errors.endTime)} {...form.register("endTime")} />
        </Field>
        <Field id="location" label="Venue / location" error={err("location")} className="md:col-span-2">
          <Input id="location" placeholder="e.g. Main Sanctuary" {...form.register("location")} />
        </Field>
        <Field id="organizerId" label="Organizer" error={err("organizerId")}>
          <OptionSelect name="organizerId" items={options.members} placeholder="No organizer yet" />
        </Field>
        <Field id="departmentId" label="Lead department" error={err("departmentId")}>
          <OptionSelect name="departmentId" items={options.departments} placeholder="No department" />
        </Field>
        <div className="md:col-span-4">
          {conflicts === null ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" /> Checking the calendar…
            </p>
          ) : conflicts.length ? (
            <div className="grid gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Calendar check: you can still save, but review these clashes with the team.
              </p>
              <ConflictList conflicts={conflicts} selfId={conflicts[0].eventIds[0]} />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No other events are scheduled at this time.</p>
          )}
        </div>
      </section>

      <section className="grid gap-4 border-t pt-6 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-5">
          <h3 className="text-sm font-semibold">People</h3>
          <p className="text-xs text-muted-foreground">
            Children, VIPs and speakers are counted within expected attendees and invited guests.
          </p>
        </div>
        <NumberField name="expectedAttendees" label="Expected attendees" />
        <NumberField name="invitedGuests" label="Invited guests" hint="From outside the church" />
        <NumberField name="childrenCount" label="Children" />
        <NumberField name="vipCount" label="VIPs" />
        <NumberField name="speakersCount" label="Speakers" />
      </section>
    </>
  );
}

function PrioritySelect() {
  const form = useFormContext<EventFormInput>();
  return (
    <Controller
      control={form.control}
      name="priority"
      render={({ field }) => (
        <Select value={field.value} onValueChange={field.onChange}>
          <SelectTrigger id="priority" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map((p) => (
              <SelectItem key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

function OptionSelect({
  name,
  items,
  placeholder,
}: {
  name: "organizerId" | "departmentId";
  items: { id: string; name: string }[];
  placeholder: string;
}) {
  const form = useFormContext<EventFormInput>();
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Select value={field.value || NONE} onValueChange={(v) => field.onChange(v === NONE ? "" : v)}>
          <SelectTrigger id={name} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{placeholder}</SelectItem>
            {items.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

function NumberField({
  name,
  label,
  hint,
}: {
  name: "expectedAttendees" | "invitedGuests" | "childrenCount" | "vipCount" | "speakersCount";
  label: string;
  hint?: string;
}) {
  const form = useFormContext<EventFormInput>();
  const error = form.formState.errors[name]?.message;
  return (
    <Field id={name} label={label} error={error} hint={hint}>
      <Input
        id={name}
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        aria-invalid={Boolean(error)}
        {...form.register(name, { valueAsNumber: true })}
      />
    </Field>
  );
}
