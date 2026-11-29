import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Permission } from "./permissions";

export type ActiveChurch = {
  id: string;
  name: string;
  logoUrl: string | null;
  location: string | null;
  address: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  currency: string;
  defaultContingencyPct: number;
  defaultReservePct: number;
  timezone: string;
};

export type MembershipSummary = {
  churchId: string;
  churchName: string;
  roleName: string;
};

export type SessionContext = {
  user: { id: string; email: string; fullName: string; phone: string | null };
  church: ActiveChurch | null;
  role: { id: string; key: string; name: string } | null;
  permissions: Permission[];
  memberships: MembershipSummary[];
};

export type ChurchContext = SessionContext & {
  church: ActiveChurch;
  role: { id: string; key: string; name: string };
};

const MEMBERSHIP_SELECT =
  "church:churches!inner(id, name, logo_url, location, address, contact_email, contact_phone, currency, default_contingency_pct, default_reserve_pct, timezone), role:roles!inner(id, key, name, permissions)";

async function resolveCurrentUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export const getCurrentUser = cache(resolveCurrentUser);

/**
 * Uncached resolver. Server actions must use this (via `resolveChurchContext` or directly):
 * an action that redirects renders the next page in the same request, so a cached context
 * read before the action's write would leak stale data into that render.
 */
export async function resolveSessionContext(): Promise<SessionContext> {
  const user = await resolveCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const loadMemberships = () =>
    supabase
      .from("church_members")
      .select(MEMBERSHIP_SELECT)
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("joined_at", { ascending: true });

  let { data: memberships } = await loadMemberships();
  if (!memberships?.length) {
    // Always reload: a concurrent render may have claimed the invitation first, and the
    // claim's row lock guarantees that its result is committed by the time this returns.
    await supabase.rpc("claim_invitations");
    ({ data: memberships } = await loadMemberships());
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, phone, active_church_id")
    .eq("id", user.id)
    .single();

  const rows = memberships ?? [];
  const active = rows.find((m) => m.church.id === profile?.active_church_id) ?? rows[0];

  return {
    user: {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName: profile?.full_name || user.email || "",
      phone: profile?.phone ?? null,
    },
    church: active
      ? {
          id: active.church.id,
          name: active.church.name,
          logoUrl: active.church.logo_url,
          location: active.church.location,
          address: active.church.address,
          contactEmail: active.church.contact_email,
          contactPhone: active.church.contact_phone,
          currency: active.church.currency,
          defaultContingencyPct: Number(active.church.default_contingency_pct),
          defaultReservePct: Number(active.church.default_reserve_pct),
          timezone: active.church.timezone,
        }
      : null,
    role: active ? { id: active.role.id, key: active.role.key, name: active.role.name } : null,
    permissions: (active?.role.permissions ?? []) as Permission[],
    memberships: rows.map((m) => ({
      churchId: m.church.id,
      churchName: m.church.name,
      roleName: m.role.name,
    })),
  };
}

/** Per-render cached context for Server Components. */
export const getSessionContext = cache(resolveSessionContext);

function requireChurch(ctx: SessionContext): ChurchContext {
  if (!ctx.church || !ctx.role) redirect("/onboarding");
  return ctx as ChurchContext;
}

/** For pages inside the app shell: guarantees a signed-in user with an active church. */
export async function getChurchContext(): Promise<ChurchContext> {
  return requireChurch(await getSessionContext());
}

/** Uncached variant of `getChurchContext` for server actions. */
export async function resolveChurchContext(): Promise<ChurchContext> {
  return requireChurch(await resolveSessionContext());
}

export function can(ctx: Pick<SessionContext, "permissions">, permission: Permission) {
  return ctx.permissions.includes(permission);
}
