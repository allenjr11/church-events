"use client";

import { format, parseISO } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCompact, formatMoney } from "@/lib/format";

const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" };
const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: "1px solid var(--border)",
  boxShadow: "var(--shadow-raised)",
  fontSize: 12,
};

const truncate = (s: string, n = 14) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function BudgetChart({
  data,
  currency,
}: {
  data: { name: string; planned: number; approved: number; actual: number }[];
  currency: string;
}) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={AXIS} tickFormatter={(v) => truncate(v)} interval={0} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS} tickFormatter={formatCompact} width={48} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => formatMoney(Number(value), currency)}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Bar dataKey="planned" name="Planned" fill="var(--chart-3)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="approved" name="Approved" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="actual" name="Actual" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MonthlyChart({
  data,
  currency,
}: {
  data: { month: string; events: number; expenses: number }[];
  currency: string;
}) {
  const rows = data.map((d) => ({ ...d, label: format(parseISO(d.month), "MMM yy") }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} />
          <YAxis yAxisId="money" tickLine={false} axisLine={false} tick={AXIS} tickFormatter={formatCompact} width={48} />
          <YAxis yAxisId="count" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} width={28} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) => (name === "Approved expenses" ? formatMoney(Number(value), currency) : value)}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Bar yAxisId="money" dataKey="expenses" name="Approved expenses" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={32} />
          <Line yAxisId="count" dataKey="events" name="Events" stroke="var(--chart-4)" strokeWidth={2} dot={{ r: 3 }} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
