/**
 * Slot engine — pure functions, no database access, fully unit-tested (tests/slots.test.ts).
 *
 * A slot is a possible start time for a service on one calendar day. A slot is:
 *  - "open"   when the whole service (+ cleanup buffer) fits in working hours and overlaps nothing busy
 *  - "taken"  when it overlaps an existing appointment or time off
 *  - "past"   when it starts sooner than the minimum booking notice
 */
import { type DateKey, addDays, dateKeyInTz, daysBetween, weekdayOf, zonedInstant } from "./time";

export type SlotState = "open" | "taken" | "past";

export interface Slot {
  start: Date;
  end: Date;
  state: SlotState;
}

export interface Interval {
  start: Date;
  end: Date;
}

export interface WorkingHours {
  weekday: number;
  startMinute: number;
  endMinute: number;
}

export interface SlotInput {
  dateKey: DateKey;
  timezone: string;
  hours: WorkingHours[];
  durationMinutes: number;
  bufferMinutes: number;
  stepMinutes: number;
  minNoticeMinutes: number;
  maxDaysAhead: number;
  now: Date;
  /** Appointment ranges (start → blocked_until) and time off. Half-open: [start, end). */
  busy: Interval[];
}

export type DayStatus = "ok" | "closed" | "before_today" | "too_far";

export interface DaySlots {
  dateKey: DateKey;
  status: DayStatus;
  slots: Slot[];
}

const MINUTE = 60_000;

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

export function bookableWindow(now: Date, timezone: string, maxDaysAhead: number) {
  const today = dateKeyInTz(now, timezone);
  return { first: today, last: addDays(today, maxDaysAhead) };
}

export function computeDaySlots(input: SlotInput): DaySlots {
  const { dateKey, timezone, now } = input;
  const { first, last } = bookableWindow(now, timezone, input.maxDaysAhead);
  if (daysBetween(first, dateKey) < 0) return { dateKey, status: "before_today", slots: [] };
  if (daysBetween(dateKey, last) < 0) return { dateKey, status: "too_far", slots: [] };

  const weekday = weekdayOf(dateKey);
  const intervals = input.hours
    .filter((h) => h.weekday === weekday && h.endMinute > h.startMinute)
    .sort((a, b) => a.startMinute - b.startMinute);
  if (intervals.length === 0) return { dateKey, status: "closed", slots: [] };

  const earliest = now.getTime() + input.minNoticeMinutes * MINUTE;
  const step = Math.max(5, input.stepMinutes);
  const seen = new Set<number>();
  const slots: Slot[] = [];

  // The service and its cleanup buffer must both finish inside the same opening-hours range,
  // so cleanup never spills into a break or past closing time.
  const blockMinutes = input.durationMinutes + input.bufferMinutes;
  for (const h of intervals) {
    for (let m = h.startMinute; m + blockMinutes <= h.endMinute; m += step) {
      const start = zonedInstant(dateKey, m, timezone);
      if (seen.has(start.getTime())) continue; // overlapping hour rows or a DST repeat
      seen.add(start.getTime());
      const end = new Date(start.getTime() + input.durationMinutes * MINUTE);
      const blocked: Interval = { start, end: new Date(end.getTime() + input.bufferMinutes * MINUTE) };

      let state: SlotState = "open";
      if (start.getTime() < earliest) state = "past";
      else if (input.busy.some((b) => overlaps(blocked, b))) state = "taken";
      slots.push({ start, end, state });
    }
  }
  slots.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { dateKey, status: "ok", slots };
}

/** True when a requested start time is exactly one of the open slots for that day. */
export function isOpenSlot(day: DaySlots, start: Date): boolean {
  return day.slots.some((s) => s.state === "open" && s.start.getTime() === start.getTime());
}
