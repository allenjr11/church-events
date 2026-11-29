"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { dbError, type ActionResult } from "@/lib/action-result";
import { resolveChurchContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";

export async function markNotificationRead(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Unknown notification." };
  const ctx = await resolveChurchContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", ctx.user.id)
    .is("read_at", null);
  if (error) return dbError(error, "We could not update the notification.");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const ctx = await resolveChurchContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", ctx.user.id)
    .eq("church_id", ctx.church.id)
    .is("read_at", null);
  if (error) return dbError(error, "We could not update notifications.");
  revalidatePath("/", "layout");
  return { ok: true, message: "All notifications marked as read." };
}
