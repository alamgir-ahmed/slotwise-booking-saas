import type { Metadata } from "next";
import Link from "next/link";
import { and, gte, lt } from "drizzle-orm";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDb } from "@/db";
import { timeOff, weeklyHours } from "@/db/schema";
import { getSettings, listAppointmentsBetween } from "@/lib/booking";
import { addDays, dateKeyInTz, formatDateKey, isDateKey, minuteOfDayInTz, startOfWeek, tzAbbrev, weekdayOf, zonedInstant } from "@/lib/time";
import { CalendarEvent } from "@/components/admin/CalendarEvent";

export const metadata: Metadata = { title: "Calendar", robots: { index: false } };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const db = await getDb();
  const settings = await getSettings(db);
  const tz = settings.timezone;
  const today = dateKeyInTz(new Date(), tz);
  const weekStart = startOfWeek(week && isDateKey(week) ? week : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const from = zonedInstant(weekStart, 0, tz);
  const to = zonedInstant(addDays(weekStart, 7), 0, tz);

  const [appts, hours, off] = await Promise.all([
    listAppointmentsBetween(db, from, to),
    db.select().from(weeklyHours),
    db.select().from(timeOff).where(and(lt(timeOff.startsAt, to), gte(timeOff.endsAt, from))),
  ]);
  const active = appts.filter((a) => a.status !== "cancelled");
  const cancelledCount = appts.length - active.length;

  // Grid spans from the earliest opening to the latest closing (whole hours), at least 9:00–17:00.
  const startH = Math.min(9, ...hours.map((h) => Math.floor(h.startMinute / 60)));
  const endH = Math.max(17, ...hours.map((h) => Math.ceil(h.endMinute / 60)));
  const span = (endH - startH) * 60;
  const pct = (min: number) => ((min - startH * 60) / span) * 100;
  const hourRows = Array.from({ length: endH - startH }, (_, i) => startH + i);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">Calendar</h1>
          <p className="mt-2 text-ink-2">
            Week of {formatDateKey(weekStart, { month: "long", day: "numeric", year: "numeric" })}, {active.length} appointment{active.length === 1 ? "" : "s"}
            {cancelledCount ? ` (${cancelledCount} cancelled, hidden)` : ""}. Times in {tzAbbrev(from, tz)}.
          </p>
        </div>
        <nav aria-label="Change week" className="flex items-center gap-1">
          <Link className="btn-secondary btn-sm px-2" href={`/admin/calendar?week=${addDays(weekStart, -7)}`} aria-label="Previous week">
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
          <Link className="btn-secondary btn-sm" href="/admin/calendar">
            This week
          </Link>
          <Link className="btn-secondary btn-sm px-2" href={`/admin/calendar?week=${addDays(weekStart, 7)}`} aria-label="Next week">
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </nav>
      </div>

      <div className="panel mt-6 overflow-x-auto" role="region" aria-label="Week calendar" tabIndex={0}>
        <div className="grid min-w-[760px] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          <div className="border-b border-line" />
          {days.map((d) => (
            <div key={d} className={`border-b border-l border-line px-2 py-2 text-center ${d === today ? "bg-harbor-50" : ""}`}>
              <p className="text-xs font-semibold text-ink-2">{formatDateKey(d, { weekday: "short" })}</p>
              <p className={`font-display text-xl font-bold tabular ${d === today ? "text-harbor" : ""}`}>{formatDateKey(d, { day: "numeric" })}</p>
            </div>
          ))}

          <div className="relative" style={{ height: `${(endH - startH) * 56}px` }}>
            {hourRows.map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[0.7rem] text-ink-3 tabular" style={{ top: `${pct(h * 60)}%` }}>
                {h === startH ? "" : `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`}
              </span>
            ))}
          </div>
          {days.map((d) => {
            const wd = weekdayOf(d);
            const open = hours.filter((h) => h.weekday === wd).sort((a, b) => a.startMinute - b.startMinute);
            // Closed stretches are hatched: the inverse of the opening hours.
            const closed: [number, number][] = [];
            let cursor = startH * 60;
            for (const o of open) {
              if (o.startMinute > cursor) closed.push([cursor, o.startMinute]);
              cursor = Math.max(cursor, o.endMinute);
            }
            if (cursor < endH * 60) closed.push([cursor, endH * 60]);
            const dayStart = zonedInstant(d, 0, tz).getTime();
            const dayEnd = zonedInstant(addDays(d, 1), 0, tz).getTime();
            const dayOff = off.filter((o) => o.startsAt.getTime() < dayEnd && o.endsAt.getTime() > dayStart);
            const dayAppts = active.filter((a) => dateKeyInTz(a.startsAt, tz) === d);
            return (
              <div key={d} className="relative border-l border-line" style={{ height: `${(endH - startH) * 56}px` }}>
                {hourRows.map((h) => (
                  <div key={h} className="absolute inset-x-0 border-t border-line/70" style={{ top: `${pct(h * 60)}%` }} />
                ))}
                {closed.map(([s, e]) => (
                  <div key={s} className="hatch absolute inset-x-0 bg-sunk/50" style={{ top: `${pct(s)}%`, height: `${pct(e) - pct(s)}%` }} aria-hidden />
                ))}
                {dayOff.map((o) => {
                  const s = Math.max(startH * 60, o.startsAt.getTime() <= dayStart ? 0 : minuteOfDayInTz(o.startsAt, tz));
                  const e = Math.min(endH * 60, o.endsAt.getTime() >= dayEnd ? 24 * 60 : minuteOfDayInTz(o.endsAt, tz));
                  return (
                    <div key={o.id} className="hatch absolute inset-x-0.5 grid place-items-center rounded-[6px] border border-dashed border-line-strong bg-surface/70 p-1 text-center text-[0.72rem] font-semibold text-ink-2" style={{ top: `${pct(s)}%`, height: `${pct(e) - pct(s)}%` }}>
                      <span className="rounded bg-surface px-1">Time off{o.reason ? `: ${o.reason}` : ""}</span>
                    </div>
                  );
                })}
                {dayAppts.map((a) => {
                  const s = minuteOfDayInTz(a.startsAt, tz);
                  const e = s + a.durationMinutes;
                  return <CalendarEvent key={a.id} a={a} timezone={tz} maxDaysAhead={settings.maxDaysAhead} top={pct(s)} height={pct(e) - pct(s)} />;
                })}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-sm text-ink-3">Hatched areas are outside opening hours or blocked as time off. Select an appointment to see details, move it or cancel it.</p>
    </div>
  );
}
