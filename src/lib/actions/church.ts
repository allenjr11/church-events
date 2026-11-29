"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { dbError, invalid, type ActionResult } from "@/lib/action-result";
import { can, resolveChurchContext, resolveSessionContext } from "@/lib/auth/context";
import { createClient } from "@/lib/supabase/server";
import {
  changeRoleSchema,
  churchProfileSchema,
  createChurchSchema,
  inviteMemberSchema,
  profileSchema,
  type ChurchProfileInput,
  type CreateChurchInput,
  type InviteMemberInput,
  type ProfileInput,
} from "@/lib/validation/church";

const FORBIDDEN: ActionResult<never> = { ok: false, error: "You do not have permission to do that." };

export async function createChurch(input: CreateChurchInput): Promise<ActionResult> {
  const parsed = createChurchSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_church", {
    p_name: parsed.data.name,
    p_location: parsed.data.location ?? undefined,
    p_currency: parsed.data.currency,
    p_contact_email: parsed.data.contactEmail ?? undefined,
    p_contact_phone: parsed.data.contactPhone ?? undefined,
  });
  if (error) return dbError(error, "We could not create the church. Please try again.");

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function switchChurch(churchId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(churchId).success) return { ok: false, error: "Unknown church." };
  const ctx = await resolveSessionContext();
  if (!ctx.memberships.some((m) => m.churchId === churchId)) return FORBIDDEN;

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ active_church_id: churchId }).eq("id", ctx.user.id);
  if (error) return dbError(error, "We could not switch church.");

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateChurchProfile(input: ChurchProfileInput): Promise<ActionResult> {
  const parsed = churchProfileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await resolveChurchContext();
  if (!can(ctx, "church.manage")) return FORBIDDEN;

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("churches")
    .update({
      name: d.name,
      location: d.location,
      address: d.address,
      currency: d.currency,
      contact_email: d.contactEmail,
      contact_phone: d.contactPhone,
      default_contingency_pct: d.defaultContingencyPct,
      default_reserve_pct: d.defaultReservePct,
    })
    .eq("id", ctx.church.id);
  if (error) return dbError(error, "We could not save the church profile.");

  revalidatePath("/", "layout");
  return { ok: true, message: "Church profile saved." };
}

export async function inviteMember(input: InviteMemberInput): Promise<ActionResult> {
  const parsed = inviteMemberSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await resolveChurchContext();
  if (!can(ctx, "members.manage")) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("invite_member", {
    p_church_id: ctx.church.id,
    p_email: parsed.data.email,
    p_role_key: parsed.data.roleKey,
  });
  if (error) return dbError(error, "We could not send the invitation.");

  revalidatePath("/settings/members");
  return {
    ok: true,
    message:
      data?.status === "active"
        ? `${parsed.data.email} already had an account and has been added.`
        : `Invitation saved. ${parsed.data.email} joins automatically after signing up with that email.`,
  };
}

export async function changeMemberRole(input: z.input<typeof changeRoleSchema>): Promise<ActionResult> {
  const parsed = changeRoleSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await resolveChurchContext();
  if (!can(ctx, "members.manage")) return FORBIDDEN;

  const supabase = await createClient();
  const { data: role } = await supabase
    .from("roles")
    .select("id")
    .eq("church_id", ctx.church.id)
    .eq("key", parsed.data.roleKey)
    .single();
  if (!role) return { ok: false, error: "Unknown role." };

  const { error } = await supabase
    .from("church_members")
    .update({ role_id: role.id })
    .eq("id", parsed.data.memberId)
    .eq("church_id", ctx.church.id);
  if (error) return dbError(error, "We could not change the role.");

  revalidatePath("/", "layout");
  return { ok: true, message: "Role updated." };
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(memberId).success) return { ok: false, error: "Unknown member." };
  const ctx = await resolveChurchContext();
  if (!can(ctx, "members.manage")) return FORBIDDEN;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("church_members")
    .delete()
    .eq("id", memberId)
    .eq("church_id", ctx.church.id)
    .select("id");
  if (error) return dbError(error, "We could not remove the member.");
  if (!data?.length) return { ok: false, error: "That member no longer exists." };

  revalidatePath("/", "layout");
  return { ok: true, message: "Removed from the church." };
}

export async function updateMyProfile(input: ProfileInput): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await resolveSessionContext();

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone })
    .eq("id", ctx.user.id);
  if (error) return dbError(error, "We could not save your profile.");

  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}
