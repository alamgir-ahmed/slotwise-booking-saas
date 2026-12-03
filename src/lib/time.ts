import { TZDate } from "@date-fns/tz";

/** A calendar date written as YYYY-MM-DD, always interpreted in the business time zone. */
export type DateKey = string;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): value is DateKey {
  if (!DATE_KEY_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function parts(key: DateKey) {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m, d };
}

/** The instant at `minuteOfDay` minutes after local midnight on `key` in time zone `tz`. */
export function zonedInstant(key: DateKey, minuteOfDay: number, tz: string): Date {
  const { y, m, d } = parts(key);
  const t = new TZDate(y, m - 1, d, 0, 0, 0, tz);
  t.setMinutes(minuteOfDay); // TZDate handles DST changes in the zone
  return new Date(t.getTime());
}

/** The calendar date of an instant, as seen in time zone `tz`. */
export function dateKeyInTz(instant: Date, tz: string): DateKey {
  const t = new TZDate(instant.getTime(), tz);
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Minutes after local midnight of an instant in time zone `tz`. */
export function minuteOfDayInTz(instant: Date, tz: string): number {
  const t = new TZDate(instant.getTime(), tz);
  return t.getHours() * 60 + t.getMinutes();
}

/** 0 = Sunday … 6 = Saturday, for a calendar date. */
export function weekdayOf(key: DateKey): number {
  const { y, m, d } = parts(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(key: DateKey, days: number): DateKey {
  const { y, m, d } = parts(key);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(from: DateKey, to: DateKey): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

/** Monday of the week that contains `key`. */
export function startOfWeek(key: DateKey): DateKey {
  const wd = weekdayOf(key);
  return addDays(key, wd === 0 ? -6 : 1 - wd);
}

export function minutesToHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hhmmToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59 || (h === 24 && m !== 0)) return null;
  return h * 60 + m;
}

// ---------- Display formatting (always in the business time zone) ----------

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, opts: Intl.DateTimeFormatOptions) {
  const k = tz + JSON.stringify(opts);
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, ...opts });
    fmtCache.set(k, f);
  }
  return f;
}

export const formatTime = (d: Date, tz: string) => fmt(tz, { hour: "numeric", minute: "2-digit" }).format(d);
export const formatDateLong = (d: Date, tz: string) =>
  fmt(tz, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(d);
export const formatDateShort = (d: Date, tz: string) =>
  fmt(tz, { weekday: "short", month: "short", day: "numeric" }).format(d);
export const formatDateTime = (d: Date, tz: string) =>
  fmt(tz, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
export const tzAbbrev = (d: Date, tz: string) =>
  fmt(tz, { timeZoneName: "short" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? tz;

/** Formats a DateKey (calendar date) without any time-zone shift. */
export function formatDateKey(key: DateKey, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  const { y, m, d } = parts(key);
  return fmt("UTC", opts).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Current time in ms. A function so server components read the clock once per render explicitly. */
export const nowMs = () => Date.now();
