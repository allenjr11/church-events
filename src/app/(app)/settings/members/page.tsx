import { format, parseISO } from "date-fns";
import type { Metadata } from "next";
import { Suspense } from "react";

import { InviteMemberForm } from "@/components/settings/invite-member-form";
import { MemberActions, RoleSelect } from "@/components/settings/member-controls";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getChurchContext } from "@/lib/auth/context";
import { initials } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] rounded-xl" />}>
      <Members />
    </Suspense>
  );
}

async function Members() {
  const ctx = await getChurchContext();
  const manage = can(ctx, "members.manage");
  const supabase = await createClient();
  const [{ data: members, error }, { data: roles }] = await Promise.all([
    supabase
      .from("church_members")
      .select(
        "id, status, invited_email, joined_at, created_at, user:profiles!church_members_user_id_fkey(id, full_name, email), role:roles!inner(key, name, sort_order)",
      )
      .eq("church_id", ctx.church.id)
      .neq("status", "disabled")
      .order("created_at"),
    supabase.from("roles").select("key, name").eq("church_id", ctx.church.id).order("sort_order"),
  ]);
  if (error) throw new Error(error.message);

  const sorted = [...members].sort(
    (a, b) => Number(a.status === "invited") - Number(b.status === "invited") || a.role.sort_order - b.role.sort_order,
  );
  const roleOptions = roles ?? [];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {members.filter((m) => m.status === "active").length} active ·{" "}
            {members.filter((m) => m.status === "invited").length} pending invitations
          </CardDescription>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden md:table-cell">Joined</TableHead>
              <TableHead className="w-12 pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((m) => {
              const name = m.user?.full_name || m.invited_email || "Unknown";
              const email = m.user?.email ?? m.invited_email ?? "";
              const isSelf = m.user?.id === ctx.user.id;
              return (
                <TableRow key={m.id}>
                  <TableCell className="pl-5">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-[0.7rem] font-semibold text-accent-foreground">
                        {initials(name)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate font-medium">
                          {m.status === "invited" ? email : name}
                          {isSelf && <Badge variant="muted">You</Badge>}
                          {m.status === "invited" && <Badge variant="warning">Invited</Badge>}
                        </p>
                        {m.status === "active" && <p className="truncate text-xs text-muted-foreground">{email}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {manage ? (
                      <RoleSelect memberId={m.id} value={m.role.key} roles={roleOptions} />
                    ) : (
                      <span className="text-sm">{m.role.name}</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {m.joined_at ? format(parseISO(m.joined_at), "d MMM yyyy") : "—"}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    {manage && (
                      <MemberActions memberId={m.id} name={m.status === "invited" ? email : name} invited={m.status === "invited"} isSelf={isSelf} />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Invite someone</CardTitle>
          <CardDescription>
            {manage
              ? "People with an account are added immediately. Others join automatically when they sign up with this email."
              : "Only members with the “Invite members” permission can invite people."}
          </CardDescription>
        </CardHeader>
        {manage && (
          <CardContent>
            <InviteMemberForm roles={roleOptions} />
          </CardContent>
        )}
      </Card>
    </div>
  );
}
