import { differenceInCalendarDays, format, isSameMonth, isSameYear, parseISO } from "date-fns";

export function formatMoney(amount: number | string | null | undefined, currency: string) {
  const value = Number(amount ?? 0);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  })
    .format(value)
    .replace(/\u00a0/g, " ");
}

export function formatCompact(value: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en").format(value);
}

export function formatDateRange(start: string, end: string) {
  const s = parseISO(start);
  const e = parseISO(end);
  if (start === end) return format(s, "EEE d MMM yyyy");
  if (isSameMonth(s, e)) return `${format(s, "d")}–${format(e, "d MMM yyyy")}`;
  if (isSameYear(s, e)) return `${format(s, "d MMM")} – ${format(e, "d MMM yyyy")}`;
  return `${format(s, "d MMM yyyy")} – ${format(e, "d MMM yyyy")}`;
}

export function formatShortDate(date: string) {
  return format(parseISO(date), "d MMM");
}

export function countdownLabel(start: string, end: string, today: string) {
  const t = parseISO(today);
  const untilStart = differenceInCalendarDays(parseISO(start), t);
  if (untilStart > 1) return `in ${untilStart} days`;
  if (untilStart === 1) return "tomorrow";
  if (untilStart === 0) return "today";
  if (differenceInCalendarDays(parseISO(end), t) >= 0) return "happening now";
  return `${Math.abs(untilStart)} days ago`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Today's date (YYYY-MM-DD) in the given IANA time zone. */
export function todayIn(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
}

export function timeRange(start: string | null, end: string | null) {
  if (!start) return null;
  return end ? `${start.slice(0, 5)}–${end.slice(0, 5)}` : `from ${start.slice(0, 5)}`;
}
