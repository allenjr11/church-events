import { Suspense } from "react";

import { MobileNav } from "@/components/shell/mobile-nav";
import {
  ChurchSwitcherSection,
  NotificationBell,
  SectionSkeleton,
  UserSection,
} from "@/components/shell/shell-sections";
import { SidebarNav } from "@/components/shell/sidebar-nav";
import { Skeleton } from "@/components/ui/skeleton";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="border-b border-sidebar-border p-3">
          <Suspense fallback={<SectionSkeleton />}>
            <ChurchSwitcherSection />
          </Suspense>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav />
        </div>
        <div className="border-t border-sidebar-border p-3">
          <Suspense fallback={<SectionSkeleton />}>
            <UserSection />
          </Suspense>
        </div>
      </aside>

      <div className="lg:pl-68">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <MobileNav
            header={
              <Suspense fallback={<SectionSkeleton />}>
                <ChurchSwitcherSection />
              </Suspense>
            }
          />
          <div className="flex-1" />
          <Suspense fallback={<Skeleton className="size-9 rounded-lg" />}>
            <NotificationBell />
          </Suspense>
          <div className="lg:hidden">
            <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
              <UserSection compact />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
