"use client";

import { Calculator, Plus, X } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CALCULATED_KEYS, catalogRequirement, customRequirement } from "@/lib/events/form";
import { REQUIREMENT_CATALOG, REQUIREMENT_GROUPS, customRequirementKey, type RequirementGroup } from "@/lib/events/requirements";
import { cn } from "@/lib/utils";
import type { EventFormInput } from "@/lib/validation/event";

const GROUPS = Object.keys(REQUIREMENT_GROUPS) as RequirementGroup[];

export function RequirementsStep() {
  const form = useFormContext<EventFormInput>();
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "requirements", keyName: "fieldId" });
  const [label, setLabel] = useState("");
  const [unit, setUnit] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const selected = new Map(fields.map((f, i) => [f.key, i]));
  const custom = fields.map((f, i) => ({ ...f, index: i })).filter((f) => f.isCustom);

  const toggle = (key: string, on: boolean) => {
    const index = selected.get(key);
    if (on && index === undefined) append(catalogRequirement(key));
    if (!on && index !== undefined) remove(index);
  };

  const addCustom = () => {
    const name = label.trim();
    if (name.length < 2) return setCustomError("Enter at least 2 characters");
    if (selected.has(customRequirementKey(name))) return setCustomError("Already added");
    append(customRequirement(name, unit));
    setLabel("");
    setUnit("");
    setCustomError(null);
  };

  return (
    <>
      <div>
        <h2 className="text-base font-semibold">What does this event need?</h2>
        <p className="text-sm text-muted-foreground">
          Tick everything you will need to arrange. Items marked{" "}
          <Calculator className="inline size-3.5 text-primary" aria-label="calculated" /> get a quantity calculated from
          your headcount in the next step; the rest you can fill in by hand.
        </p>
      </div>

      {GROUPS.map((group) => (
        <fieldset key={group} className="grid gap-2">
          <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{REQUIREMENT_GROUPS[group]}</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {REQUIREMENT_CATALOG.filter((r) => r.group === group).map(({ key, label: name, icon: Icon, shared }) => {
              const on = selected.has(key);
              const id = `req-${key}`;
              return (
                <label
                  key={key}
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                    on ? "border-primary/40 bg-accent/50" : "hover:bg-muted/50",
                  )}
                >
                  <Checkbox id={id} checked={on} onCheckedChange={(v) => toggle(key, v === true)} />
                  <Icon className={cn("size-4 shrink-0", on ? "text-primary" : "text-muted-foreground")} />
                  <span className="min-w-0 flex-1 text-sm">
                    {name}
                    {shared && <span className="block text-[0.7rem] text-muted-foreground">Shared church resource</span>}
                  </span>
                  {CALCULATED_KEYS.has(key) && <Calculator className="size-3.5 shrink-0 text-primary/70" aria-label="Calculated" />}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}

      <fieldset className="grid gap-3 border-t pt-6">
        <legend className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Something else</legend>
        {custom.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Custom requirements">
            {custom.map((c) => (
              <li key={c.fieldId} className="inline-flex items-center gap-1.5 rounded-full border bg-accent/50 py-1 pr-1 pl-3 text-sm">
                {c.label}
                {c.unit && <span className="text-xs text-muted-foreground">({c.unit})</span>}
                <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${c.label}`} onClick={() => remove(c.index)}>
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_12rem_auto]">
          <div className="grid gap-1.5">
            <Label htmlFor="custom-req" className="text-[0.8rem]">Custom requirement</Label>
            <Input
              id="custom-req"
              value={label}
              placeholder="e.g. Choir robes"
              aria-invalid={Boolean(customError)}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="custom-unit" className="text-[0.8rem]">Unit (optional)</Label>
            <Input id="custom-unit" value={unit} placeholder="e.g. robes" onChange={(e) => setUnit(e.target.value)} />
          </div>
          <Button type="button" variant="outline" onClick={addCustom}>
            <Plus />
            Add
          </Button>
        </div>
        {customError && (
          <p role="alert" className="text-xs text-destructive">
            {customError}
          </p>
        )}
        {form.formState.errors.requirements?.message && (
          <p role="alert" className="text-xs text-destructive">
            {form.formState.errors.requirements.message}
          </p>
        )}
      </fieldset>
    </>
  );
}
