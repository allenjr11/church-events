"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormProvider, useForm, useWatch, type FieldErrors, type Path } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { checkEventConflicts, saveEvent } from "@/lib/actions/events";
import type { Conflict } from "@/lib/events/conflicts";
import type { FormOptions } from "@/lib/events/data";
import { headcountOf, recalculateRequirements, type ChurchDefaults } from "@/lib/events/form";
import { readAssumptions, defaultAssumptions } from "@/lib/events/assumptions";
import { cn } from "@/lib/utils";
import { eventFormSchema, STEP_FIELDS, type EventFormInput, type EventFormValues } from "@/lib/validation/event";
import { AssumptionsStep } from "./assumptions-step";
import { InfoStep } from "./info-step";
import { RequirementsStep } from "./requirements-step";

const STEPS = [
  { key: "info", title: "Event details", description: "What, when, where and who" },
  { key: "requirements", title: "Requirements", description: "What the event needs" },
  { key: "assumptions", title: "Assumptions & review", description: "Quantities and final check" },
] as const;

type StepKey = (typeof STEPS)[number]["key"];

function stepOfError(errors: FieldErrors<EventFormInput>): number {
  const keys = Object.keys(errors);
  const index = STEPS.findIndex((s) => (STEP_FIELDS[s.key] as readonly string[]).some((f) => keys.includes(f)));
  return index === -1 ? 0 : index;
}

export function EventWizard({
  mode,
  eventId,
  defaults,
  options,
  church,
}: {
  mode: "create" | "edit";
  eventId?: string;
  defaults: EventFormInput;
  options: FormOptions;
  church: ChurchDefaults;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const form = useForm<EventFormInput, unknown, EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: defaults,
    mode: "onTouched",
  });

  // Keep calculated quantities in step with the headcount and assumptions.
  const watched = useWatch({ control: form.control });
  const calcKey = JSON.stringify([
    watched.expectedAttendees,
    watched.invitedGuests,
    watched.vipCount,
    watched.speakersCount,
    watched.startDate,
    watched.endDate,
    watched.assumptions,
    watched.requirements?.map((r) => [r?.key, r?.quantitySource]),
  ]);
  useEffect(() => {
    const v = form.getValues();
    const assumptions = readAssumptions(v.assumptions, defaultAssumptions(church));
    const next = recalculateRequirements(v.requirements, headcountOf(v), assumptions);
    next.forEach((r, i) => {
      const current = v.requirements[i];
      if (r.quantity !== current.quantity || r.calculation !== current.calculation) {
        form.setValue(`requirements.${i}.quantity`, r.quantity);
        form.setValue(`requirements.${i}.calculation`, r.calculation);
      }
    });
    // calcKey captures every input of the calculation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calcKey]);

  // Check the schedule for clashes whenever timing, venue, organizer or shared equipment change.
  const conflictKey = JSON.stringify([
    watched.name,
    watched.startDate,
    watched.endDate,
    watched.startTime,
    watched.endTime,
    watched.location,
    watched.organizerId,
    watched.requirements?.map((r) => r?.key).sort(),
  ]);
  const latestCheck = useRef(0);
  useEffect(() => {
    const v = form.getValues();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(v.endDate) || v.endDate < v.startDate) {
      return;
    }
    const id = ++latestCheck.current;
    const timer = setTimeout(async () => {
      const result = await checkEventConflicts({
        eventId: eventId ?? null,
        name: v.name,
        startDate: v.startDate,
        endDate: v.endDate,
        startTime: v.startTime,
        endTime: v.endTime,
        location: v.location,
        organizerId: v.organizerId,
        resources: v.requirements.map((r) => r.key),
      });
      if (id === latestCheck.current && result.ok) setConflicts(result.data ?? []);
    }, 400);
    return () => clearTimeout(timer);
    // conflictKey captures every input of the check.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conflictKey]);

  const goTo = async (target: number) => {
    if (target <= step) return setStep(target);
    for (let s = step; s < target; s++) {
      const ok = await form.trigger(STEP_FIELDS[STEPS[s].key] as unknown as Path<EventFormInput>[], { shouldFocus: true });
      if (!ok) return setStep(s);
    }
    setStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onSubmit = form.handleSubmit(
    (values) =>
      startTransition(async () => {
        setFormError(null);
        const result = await saveEvent(values, eventId);
        if (!result.ok) {
          setFormError(result.error);
          toast.error(result.error);
          let first: number | null = null;
          for (const [key, messages] of Object.entries(result.fieldErrors ?? {})) {
            form.setError(key as Path<EventFormInput>, { message: messages?.[0] });
            const s = STEPS.findIndex((st) => (STEP_FIELDS[st.key] as readonly string[]).includes(key.split(".")[0]));
            if (s !== -1) first = first === null ? s : Math.min(first, s);
          }
          if (first !== null) setStep(first);
          return;
        }
        toast.success(result.message);
        router.push(`/events/${result.data!.id}`);
      }),
    (errors) => {
      setStep(stepOfError(errors));
      toast.error("Please correct the highlighted fields.");
    },
  );

  const last = step === STEPS.length - 1;
  const current: StepKey = STEPS[step].key;

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(e) => {
          if (!last) {
            e.preventDefault();
            void goTo(step + 1);
            return;
          }
          void onSubmit(e);
        }}
        noValidate className="grid gap-6" aria-label={mode === "create" ? "New event" : "Edit event"}>
        <ol className="grid gap-2 sm:grid-cols-3" aria-label="Steps">
          {STEPS.map((s, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition-colors",
                    active ? "border-primary/50 ring-2 ring-primary/15" : "hover:bg-muted/50",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      done ? "bg-primary text-primary-foreground" : active ? "bg-accent text-primary" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">{s.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{s.description}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <Card>
          <CardContent className="grid gap-6">
            {current === "info" && (
              <InfoStep mode={mode} options={options} church={church} conflicts={conflicts} />
            )}
            {current === "requirements" && <RequirementsStep />}
            {current === "assumptions" && <AssumptionsStep mode={mode} options={options} conflicts={conflicts} />}
          </CardContent>
        </Card>

        <FormError message={formError} />

        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" onClick={() => (step === 0 ? router.back() : goTo(step - 1))} disabled={pending}>
            <ArrowLeft />
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          {last ? (
            <Button key="submit" type="submit" size="lg" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              {mode === "create" ? "Create event" : "Save changes"}
            </Button>
          ) : (
            <Button key="next" type="button" size="lg" onClick={() => goTo(step + 1)}>
              Continue
              <ArrowRight />
            </Button>
          )}
        </div>
      </form>
    </FormProvider>
  );
}
