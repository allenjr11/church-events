import { eachDayOfInterval, format, parseISO } from "date-fns";
import { UsersRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { AttendanceForm, DeleteAttendanceButton } from "@/components/events/attendance-form";
import { EmptyState } from "@/components/shell/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, getChurchContext } from "@/lib/auth/context";
import { getEvent } from "@/lib/events/data";
import { formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Attendance" };

export default function AttendancePage({ params }: PageProps<"/events/[id]/attendance">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Attendance params={params} />
    </Suspense>
  );
}

async function Attendance({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getChurchContext();
  const { id } = await params;
  const event = await getEvent(ctx.church.id, id);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_attendance")
    .select("session_date, adults, children, vips, guests, notes, recorder:profiles!event_attendance_recorded_by_fkey(full_name)")
    .eq("event_id", event.id)
    .eq("church_id", ctx.church.id)
    .order("session_date");
  if (error) throw new Error(error.message);

  const sessions = eachDayOfInterval({ start: parseISO(event.start_date), end: parseISO(event.end_date) }).map((d, i, all) => ({
    date: format(d, "yyyy-MM-dd"),
    label: all.length > 1 ? `Day ${i + 1} · ${format(d, "EEE d MMM")}` : format(d, "EEE d MMM yyyy"),
  }));
  const labelOf = (date: string) => sessions.find((s) => s.date === date)?.label ?? date;
  const total = (r: (typeof data)[number]) => r.adults + r.children + r.vips + r.guests;
  const expected = event.expected_attendees + event.invited_guests;
  const peak = data.reduce((m, r) => Math.max(m, total(r)), 0);
  const canEdit = can(ctx, "events.manage");
  const existing = Object.fromEntries(
    data.map((r) => [r.session_date, { adults: r.adults, children: r.children, vips: r.vips, guests: r.guests, notes: r.notes ?? "" }]),
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle>Recorded attendance</CardTitle>
          <CardDescription>
            Expected {formatNumber(expected)}
            {data.length ? ` · peak ${formatNumber(peak)} (${expected ? Math.round((peak / expected) * 100) : 0}% of expected)` : ""}
          </CardDescription>
        </CardHeader>
        {data.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Session</th>
                  <th className="px-3 py-2.5 text-right font-medium">Adults</th>
                  <th className="px-3 py-2.5 text-right font-medium">Children</th>
                  <th className="px-3 py-2.5 text-right font-medium">VIPs</th>
                  <th className="px-3 py-2.5 text-right font-medium">Guests</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  {canEdit && <th className="w-12 px-3 py-2.5" aria-label="Actions" />}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.map((r) => (
                  <tr key={r.session_date}>
                    <td className="px-5 py-3">
                      <span className="font-medium">{labelOf(r.session_date)}</span>
                      {(r.notes || r.recorder?.full_name) && (
                        <span className="block text-xs text-muted-foreground">
                          {[r.notes, r.recorder?.full_name && `recorded by ${r.recorder.full_name}`].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.adults)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.children)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.vips)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.guests)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNumber(total(r))}</td>
                    {canEdit && (
                      <td className="px-3 py-2 text-right">
                        <DeleteAttendanceButton eventId={event.id} sessionDate={r.session_date} label={labelOf(r.session_date)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <CardContent className="py-6">
            <EmptyState
              icon={<UsersRound className="size-5" />}
              title="No attendance recorded"
              description="Record a head count for each day of the event, on the day or afterwards."
            />
          </CardContent>
        )}
      </Card>
      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Record attendance</CardTitle>
            <CardDescription>One record per event day. Saving a day that is already recorded updates it.</CardDescription>
          </CardHeader>
          <CardContent>
            <AttendanceForm key={JSON.stringify(existing)} eventId={event.id} sessions={sessions} existing={existing} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
