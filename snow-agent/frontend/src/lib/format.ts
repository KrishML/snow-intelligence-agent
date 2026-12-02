export function formatUpdated(iso: string | null): string {
  if (!iso) return "never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Hours since an ISO timestamp, or null if unparseable. */
export function ageHours(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : (now - time) / 3_600_000;
}

export function gbp(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount)
    : "—";
}

/** Total of an Amadeus-style or normalised offer, only when it is explicitly in GBP. */
export function offerTotalGbp(option: Record<string, unknown> | null): number | null {
  if (!option) return null;
  const price = option.price as { currency?: string; grandTotal?: string } | undefined;
  if (price?.currency === "GBP" && price.grandTotal) return Number(price.grandTotal);
  if (option.currency === "GBP") {
    const total = option.total_gbp ?? option.price_gbp;
    if (total !== undefined && total !== null) return Number(total);
  }
  return null;
}

const STALE_PRICE_DAYS = 3;

/** True when stored prices are old enough that they should be re-checked before relying on them. */
export function pricesStale(createdAt: string | null, now = Date.now()): boolean {
  const age = ageHours(createdAt, now);
  return age !== null && age > STALE_PRICE_DAYS * 24;
}

export function planSummary(plan: {
  resort_name?: string | null;
  outbound_date: string;
  return_date: string;
  total_estimated_gbp: number | string | null;
  status: string;
}): string {
  return [
    `Trip to ${plan.resort_name ?? "selected resort"}`,
    `Dates: ${plan.outbound_date} to ${plan.return_date}`,
    `Estimated total: ${gbp(plan.total_estimated_gbp)}`,
    `Status: ${plan.status}`,
  ].join("\n");
}

const compactDate = (iso: string) => iso.replaceAll("-", "").slice(0, 8);

/** All-day iCalendar event; DTEND is exclusive so the return day is included. */
export function planIcs(plan: {
  id: string;
  resort_name?: string | null;
  outbound_date: string;
  return_date: string;
}): string {
  const end = new Date(`${plan.return_date}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const dtend = end.toISOString().slice(0, 10).replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Snow Intelligence//EN",
    "BEGIN:VEVENT",
    `UID:${plan.id}@snow-intelligence`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${compactDate(plan.outbound_date)}`,
    `DTEND;VALUE=DATE:${dtend}`,
    `SUMMARY:Snow trip: ${(plan.resort_name ?? "resort").replace(/[,;\\\n]/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

/** Short relative age such as "just now", "5 min ago", "3 days ago". */
export function formatAge(iso: string | null, now = Date.now()): string | null {
  const hours = ageHours(iso, now);
  if (hours === null) return null;
  const minutes = Math.max(0, Math.round(hours * 60));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (hours < 48) return `${Math.round(hours)} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** Rough markdown-to-text for screen-reader announcements. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/[*_`~#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** At most one decimal place, no trailing zeros; "—" when there is no value. */
export function round1(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return String(Math.round(value * 10) / 10);
}
