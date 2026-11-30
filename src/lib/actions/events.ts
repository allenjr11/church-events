"use server";

import { differenceInCalendarDays, parseISO } from "date-fns";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { dbError, invalid, type ActionResult } from "@/lib/action-result";
import { can, resolveChurchContext, type ChurchContext } from "@/lib/auth/context";
import { conflictsFor, type Conflict } from "@/lib/events/conflicts";
import { loadSchedule } from "@/lib/events/data";
import { REQUIREMENT_BY_KEY } from "@/lib/events/requirements";
import type { TemplateConfig } from "@/lib/events/templates";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  attendanceSchema,
  customTypeSchema,
  EVENT_STATUSES,
  eventFormSchema,
  templateSchema,
  type AttendanceInput,
  type CustomTypeInput,
  type EventFormInput,
  type TemplateInput,
} from "@/lib/validation/event";

const FORBIDDEN: ActionResult<never> = { ok: false, error: "You do not have permission to do that." };
const uuid = z.uuid();

async function eventManager(): Promise<ChurchContext | null> {
  const ctx = await resolveChurchContext();
  return can(ctx, "events.manage") ? ctx : null;
}

function revalidateEvents(eventId?: string) {
  revalidatePath("/events");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  if (eventId) revalidatePath(`/events/${eventId}`, "layout");
}

export async function saveEvent(input: EventFormInput, eventId?: string): Promise<ActionResult<{ id: string }>> {
  const parsed = eventFormSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (eventId !== undefined && !uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_event", {
    p_church_id: ctx.church.id,
    p_event_id: eventId ?? undefined,
    p_event: {
      name: v.name,
      event_type: v.eventType,
      custom_type_label: v.eventType === "custom" ? v.customTypeLabel : null,
      description: v.description,
      theme: v.theme,
      location: v.location,
      start_date: v.startDate,
      end_date: v.endDate,
      start_time: v.startTime,
      end_time: v.endTime,
      organizer_id: v.organizerId,
      department_id: v.departmentId,
      expected_attendees: v.expectedAttendees,
      invited_guests: v.invitedGuests,
      children_count: v.childrenCount,
      vip_count: v.vipCount,
      speakers_count: v.speakersCount,
      priority: v.priority,
      status: v.status,
      contingency_pct: v.assumptions.contingencyPct,
      assumptions: v.assumptions,
      template_id: eventId ? null : v.templateId,
    },
    p_requirements: v.requirements.map((r) => ({
      key: r.key,
      label: r.label,
      is_custom: r.isCustom,
      quantity: r.quantity,
      unit: r.unit,
      notes: r.notes,
      quantity_source: r.quantitySource,
      calculation: r.quantitySource === "calculated" ? r.calculation : null,
    })),
  });
  if (error) {
    if (error.code === "P0002") return { ok: false, error: "This event no longer exists." };
    if (error.code === "23503") return { ok: false, error: "The selected department no longer exists. Choose another." };
    return dbError(error, "We could not save the event. Please try again.");
  }

  revalidateEvents(data);
  return { ok: true, message: eventId ? "Event updated." : "Event created.", data: { id: data } };
}

const conflictCheckSchema = z.object({
  eventId: z.uuid().nullable(),
  name: z.string().max(200),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  startTime: z.string().max(8),
  endTime: z.string().max(8),
  location: z.string().max(200),
  organizerId: z.string().max(40),
  resources: z.array(z.string().max(64)).max(80),
});

export async function checkEventConflicts(input: z.input<typeof conflictCheckSchema>): Promise<ActionResult<Conflict[]>> {
  const parsed = conflictCheckSchema.safeParse(input);
  if (!parsed.success || parsed.data.endDate < parsed.data.startDate) return { ok: true, data: [] };
  const ctx = await resolveChurchContext();
  const d = parsed.data;
  const others = await loadSchedule(ctx, d.startDate, d.endDate);
  const conflicts = conflictsFor(
    {
      id: d.eventId ?? "new",
      name: d.name || "This event",
      start_date: d.startDate,
      end_date: d.endDate,
      start_time: d.startTime || null,
      end_time: d.endTime || null,
      location: d.location || null,
      organizer_id: d.organizerId || null,
      status: "planning",
      resources: d.resources,
    },
    others,
  );
  return { ok: true, data: conflicts };
}

export async function setEventStatus(eventId: string, status: string): Promise<ActionResult> {
  const parsedStatus = z.enum(EVENT_STATUSES).safeParse(status);
  if (!uuid.safeParse(eventId).success || !parsedStatus.success) return { ok: false, error: "Unknown event or status." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .update({ status: parsedStatus.data })
    .eq("id", eventId)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) return dbError(error, "We could not change the status.");
  if (!data.length) return { ok: false, error: "This event no longer exists." };

  revalidateEvents(eventId);
  return { ok: true, message: "Status updated." };
}

export async function deleteEvent(eventId: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase.from("events").delete().eq("id", eventId).eq("church_id", ctx.church.id).select("id");
  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        error: "This event has recorded expenses. Remove or move them first, or cancel the event instead.",
      };
    }
    return dbError(error, "We could not delete the event.");
  }
  if (!data.length) return { ok: false, error: "This event no longer exists." };

  revalidateEvents();
  return { ok: true, message: "Event deleted." };
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

export async function saveEventAsTemplate(eventId: string, input: TemplateInput): Promise<ActionResult<{ id: string }>> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select(
      "*, department:departments!events_department_id_church_id_fkey(name), requirements:event_requirements(key, label, unit, is_custom, sort_order), tasks(title, due_date, department:departments!tasks_department_id_church_id_fkey(name)), budget_items(category:budget_categories!budget_items_category_id_church_id_fkey(key))",
    )
    .eq("id", eventId)
    .eq("church_id", ctx.church.id)
    .maybeSingle();
  if (error) return dbError(error, "We could not read the event.");
  if (!event) return { ok: false, error: "This event no longer exists." };

  const requirements = [...event.requirements].sort((a, b) => a.sort_order - b.sort_order);
  const departments = [event.department?.name, ...event.tasks.map((t) => t.department?.name)].filter(
    (d): d is string => Boolean(d),
  );
  const config: TemplateConfig = {
    customTypeLabel: event.event_type === "custom" ? (event.custom_type_label ?? undefined) : undefined,
    defaults: {
      durationDays: differenceInCalendarDays(parseISO(event.end_date), parseISO(event.start_date)) + 1,
      startTime: event.start_time?.slice(0, 5) ?? null,
      endTime: event.end_time?.slice(0, 5) ?? null,
      priority: event.priority,
      expectedAttendees: event.expected_attendees,
      location: event.location ?? undefined,
      theme: event.theme ?? undefined,
      departmentName: event.department?.name,
    },
    requirements: requirements.filter((r) => !r.is_custom && REQUIREMENT_BY_KEY.has(r.key)).map((r) => r.key),
    customRequirements: requirements.filter((r) => r.is_custom).map((r) => ({ label: r.label, unit: r.unit })),
    assumptions: (event.assumptions && typeof event.assumptions === "object" ? event.assumptions : {}) as Record<string, unknown>,
    departments: [...new Set(departments)],
    budgetCategories: [
      ...new Set(event.budget_items.map((b) => b.category?.key).filter((k): k is string => Boolean(k))),
    ],
    tasks: event.tasks
      .filter((t) => t.due_date)
      .map((t) => ({
        title: t.title,
        offsetDays: differenceInCalendarDays(parseISO(t.due_date!), parseISO(event.start_date)),
        department: t.department?.name ?? null,
      }))
      .filter((t) => Math.abs(t.offsetDays) <= 365)
      .sort((a, b) => a.offsetDays - b.offsetDays),
  };

  const { data: created, error: insertError } = await supabase
    .from("event_templates")
    .insert({
      church_id: ctx.church.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      event_type: event.event_type,
      config: config as unknown as { [key: string]: Json },
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (insertError) {
    if (insertError.code === "23505") return { ok: false, error: "A template with this name already exists.", fieldErrors: { name: ["Choose another name"] } };
    return dbError(insertError, "We could not save the template.");
  }

  revalidatePath("/events/templates");
  return { ok: true, message: `Saved as template “${parsed.data.name}”.`, data: { id: created.id } };
}

export async function updateTemplate(templateId: string, input: TemplateInput): Promise<ActionResult> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(templateId).success) return { ok: false, error: "Unknown template." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_templates")
    .update({ name: parsed.data.name, description: parsed.data.description || null })
    .eq("id", templateId)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) {
    if (error.code === "23505") return { ok: false, error: "A template with this name already exists.", fieldErrors: { name: ["Choose another name"] } };
    return dbError(error, "We could not update the template.");
  }
  if (!data.length) return { ok: false, error: "System templates cannot be edited." };

  revalidatePath("/events/templates");
  return { ok: true, message: "Template updated." };
}

export async function deleteTemplate(templateId: string): Promise<ActionResult> {
  if (!uuid.safeParse(templateId).success) return { ok: false, error: "Unknown template." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_templates")
    .delete()
    .eq("id", templateId)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) return dbError(error, "We could not delete the template.");
  if (!data.length) return { ok: false, error: "System templates cannot be deleted." };

  revalidatePath("/events/templates");
  return { ok: true, message: "Template deleted." };
}

// ---------------------------------------------------------------------------
// Custom event types
// ---------------------------------------------------------------------------

export async function createCustomType(input: CustomTypeInput): Promise<ActionResult> {
  const parsed = customTypeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { error } = await supabase.from("custom_event_types").insert({
    church_id: ctx.church.id,
    name: parsed.data.name,
    description: parsed.data.description || null,
    created_by: ctx.user.id,
  });
  if (error) {
    if (error.code === "23505") return { ok: false, error: "This event type already exists.", fieldErrors: { name: ["Already exists"] } };
    return dbError(error, "We could not add the event type.");
  }

  revalidatePath("/settings/event-types");
  return { ok: true, message: `Added “${parsed.data.name}”.` };
}

export async function deleteCustomType(id: string): Promise<ActionResult> {
  if (!uuid.safeParse(id).success) return { ok: false, error: "Unknown event type." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("custom_event_types")
    .delete()
    .eq("id", id)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) return dbError(error, "We could not remove the event type.");
  if (!data.length) return { ok: false, error: "This event type no longer exists." };

  revalidatePath("/settings/event-types");
  return { ok: true, message: "Event type removed. Existing events keep their type." };
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------

export async function saveAttendance(eventId: string, input: AttendanceInput): Promise<ActionResult> {
  const parsed = attendanceSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  if (!uuid.safeParse(eventId).success) return { ok: false, error: "Unknown event." };
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data: event } = await supabase
    .from("events")
    .select("start_date, end_date")
    .eq("id", eventId)
    .eq("church_id", ctx.church.id)
    .maybeSingle();
  if (!event) return { ok: false, error: "This event no longer exists." };
  const d = parsed.data;
  if (d.sessionDate < event.start_date || d.sessionDate > event.end_date) {
    return { ok: false, error: "Choose a date within the event.", fieldErrors: { sessionDate: ["Must be within the event dates"] } };
  }

  const { error } = await supabase.from("event_attendance").upsert(
    {
      church_id: ctx.church.id,
      event_id: eventId,
      session_date: d.sessionDate,
      adults: d.adults,
      children: d.children,
      vips: d.vips,
      guests: d.guests,
      notes: d.notes || null,
      recorded_by: ctx.user.id,
    },
    { onConflict: "event_id,session_date" },
  );
  if (error) return dbError(error, "We could not save the attendance.");

  revalidatePath(`/events/${eventId}`, "layout");
  return { ok: true, message: "Attendance saved." };
}

export async function deleteAttendance(eventId: string, sessionDate: string): Promise<ActionResult> {
  if (!uuid.safeParse(eventId).success || !z.iso.date().safeParse(sessionDate).success) {
    return { ok: false, error: "Unknown attendance record." };
  }
  const ctx = await eventManager();
  if (!ctx) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_attendance")
    .delete()
    .eq("event_id", eventId)
    .eq("church_id", ctx.church.id)
    .eq("session_date", sessionDate)
    .select("id");
  if (error) return dbError(error, "We could not delete the attendance record.");
  if (!data.length) return { ok: false, error: "That record no longer exists." };

  revalidatePath(`/events/${eventId}`, "layout");
  return { ok: true, message: "Attendance record deleted." };
}
