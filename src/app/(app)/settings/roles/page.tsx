import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getChurchContext } from "@/lib/auth/context";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Roles & permissions" };

export default function RolesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-xl" />}>
      <Roles />
    </Suspense>
  );
}

async function Roles() {
  const ctx = await getChurchContext();
  const supabase = await createClient();
  const { data: roles, error } = await supabase
    .from("roles")
    .select("id, key, name, description, permissions")
    .eq("church_id", ctx.church.id)
    .order("sort_order");
  if (error) throw new Error(error.message);

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-4">
        <CardTitle>Roles &amp; permissions</CardTitle>
        <CardDescription>
          What each role can do in {ctx.church.name}. These permissions are enforced by the database for every request.
          Your role: <span className="font-medium text-foreground">{ctx.role.name}</span>.
        </CardDescription>
      </CardHeader>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-64 pl-5">Permission</TableHead>
              {roles.map((r) => (
                <TableHead key={r.id} className="min-w-28 text-center whitespace-normal">
                  {r.name}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {(Object.entries(PERMISSIONS) as [Permission, string][]).map(([key, label]) => (
              <TableRow key={key}>
                <TableCell className="pl-5 text-sm">{label}</TableCell>
                {roles.map((r) => (
                  <TableCell key={r.id} className="text-center">
                    {r.permissions.includes(key) ? (
                      <Check className="mx-auto size-4 text-primary" aria-label="Allowed" />
                    ) : (
                      <Minus className="mx-auto size-4 text-muted-foreground/40" aria-label="Not allowed" />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="pl-5 text-sm text-muted-foreground">View events, budgets and activity</TableCell>
              {roles.map((r) => (
                <TableCell key={r.id} className="text-center">
                  <Check className="mx-auto size-4 text-primary" aria-label="Allowed" />
                </TableCell>
              ))}
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}
