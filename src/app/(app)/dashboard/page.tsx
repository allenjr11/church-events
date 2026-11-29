import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardContent, DashboardSkeleton } from "@/components/dashboard/dashboard-content";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
