// Date formatting shared by the screens.

export function formatDate(iso: string | null | undefined, opts: { year?: boolean } = {}) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(opts.year && { year: "numeric" }),
  });
}

/** Calendar dates (filings) are stored as UTC midnight; show them as such. */
export function formatCalendarDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}

export function daysFromNow(iso: string) {
  return Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export function relativeDay(iso: string | null) {
  if (!iso) return "—";
  const days = daysFromNow(iso);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export function formatMoney(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}
