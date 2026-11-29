import type { Database } from "@/lib/supabase/database.types";

type Enums = Database["public"]["Enums"];

export const EVENT_TYPE_LABELS: Record<Enums["event_type"], string> = {
  sunday_service: "Sunday service",
  conference: "Conference",
  seminar: "Seminar",
  crusade: "Crusade",
  youth_event: "Youth event",
  choir_event: "Choir event",
  wedding: "Wedding",
  funeral: "Funeral",
  retreat: "Retreat",
  prayer_meeting: "Prayer meeting",
  overnight_prayer: "Overnight prayer",
  anniversary: "Church anniversary",
  mission_trip: "Mission trip",
  outreach: "Outreach",
  baptism: "Baptism",
  fundraising: "Fundraising",
  custom: "Custom",
};

export const EVENT_STATUS: Record<
  Enums["event_status"],
  { label: string; variant: "muted" | "info" | "warning" | "success" | "danger" | "secondary" }
> = {
  draft: { label: "Draft", variant: "muted" },
  planning: { label: "Planning", variant: "info" },
  awaiting_approval: { label: "Awaiting approval", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  in_progress: { label: "In progress", variant: "info" },
  completed: { label: "Completed", variant: "secondary" },
  cancelled: { label: "Cancelled", variant: "danger" },
};

export const TASK_STATUS_LABELS: Record<Enums["task_status"], string> = {
  not_started: "Not started",
  in_progress: "In progress",
  waiting: "Waiting",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PRIORITY_LABELS: Record<Enums["priority_level"], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export function eventTypeLabel(type: Enums["event_type"], custom?: string | null) {
  return type === "custom" && custom ? custom : EVENT_TYPE_LABELS[type];
}
