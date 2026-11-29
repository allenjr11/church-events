import { CalendarCheck2, ShieldCheck, Wallet } from "lucide-react";

import { Logo } from "@/components/brand/logo";

const POINTS = [
  { icon: CalendarCheck2, title: "Plan every event", body: "Timelines, tasks and departments in one place." },
  { icon: Wallet, title: "Budget with confidence", body: "Transparent budgets, approvals and actual spending." },
  { icon: ShieldCheck, title: "Built for your church", body: "Each church's data is private to its members." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-white/5"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -left-16 size-80 rounded-full bg-white/5"
        />
        <Logo inverted />
        <div className="relative max-w-md space-y-8">
          <h1 className="text-3xl leading-tight font-semibold text-balance">
            Organised events. Faithful stewardship.
          </h1>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3.5">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-4.5" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-white/70">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">Church Events</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
