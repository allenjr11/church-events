"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteAttendance, saveAttendance } from "@/lib/actions/events";
import { attendanceSchema, type AttendanceInput } from "@/lib/validation/event";

type Session = { date: string; label: string };

export function AttendanceForm({
  eventId,
  sessions,
  existing,
}: {
  eventId: string;
  sessions: Session[];
  existing: Record<string, Omit<AttendanceInput, "sessionDate">>;
}) {
  const [pending, startTransition] = useTransition();
  const first = sessions.find((s) => !existing[s.date])?.date ?? sessions[0].date;
  const blank = { adults: 0, children: 0, vips: 0, guests: 0, notes: "" };
  const form = useForm<AttendanceInput>({
    resolver: zodResolver(attendanceSchema),
    defaultValues: { sessionDate: first, ...(existing[first] ?? blank) },
  });
  const { errors } = form.formState;
  const editing = Boolean(existing[useWatch({ control: form.control, name: "sessionDate" })]);

  const onSubmit = form.handleSubmit((values) =>
    startTransition(async () => {
      const result = await saveAttendance(eventId, values);
      if (result.ok) toast.success(result.message);
      else {
        toast.error(result.error);
        Object.entries(result.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as keyof AttendanceInput, { message: m?.[0] }));
      }
    }),
  );

  const counts = [
    ["adults", "Adults"],
    ["children", "Children"],
    ["vips", "VIPs"],
    ["guests", "Guests"],
  ] as const;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-label="Record attendance">
      <Field id="sessionDate" label="Session" error={errors.sessionDate?.message}>
        <Controller
          control={form.control}
          name="sessionDate"
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(v) => {
                field.onChange(v);
                const prev = existing[v] ?? blank;
                for (const [k, val] of Object.entries(prev)) form.setValue(k as keyof AttendanceInput, val as never);
              }}
            >
              <SelectTrigger id="sessionDate" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((s) => (
                  <SelectItem key={s.date} value={s.date}>
                    {s.label}
                    {existing[s.date] ? " (recorded)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {counts.map(([name, label]) => (
          <Field key={name} id={`att-${name}`} label={label} error={errors[name]?.message}>
            <Input
              id={`att-${name}`}
              type="number"
              min={0}
              inputMode="numeric"
              aria-invalid={Boolean(errors[name])}
              {...form.register(name, { valueAsNumber: true })}
            />
          </Field>
        ))}
      </div>
      <Field id="att-notes" label="Notes" error={errors.notes?.message} hint="Optional">
        <Input id="att-notes" {...form.register("notes")} />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {editing ? "Update attendance" : "Save attendance"}
      </Button>
    </form>
  );
}

export function DeleteAttendanceButton({ eventId, sessionDate, label }: { eventId: string; sessionDate: string; label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Delete attendance for ${label}`}
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`Delete the attendance recorded for ${label}?`)) return;
        startTransition(async () => {
          const result = await deleteAttendance(eventId, sessionDate);
          if (result.ok) toast.success(result.message);
          else toast.error(result.error);
        });
      }}
    >
      {pending ? <Loader2 className="animate-spin" /> : <Trash2 className="text-muted-foreground" />}
    </Button>
  );
}
