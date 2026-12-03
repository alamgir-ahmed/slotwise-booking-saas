import type { Metadata } from "next";
import { asc, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { timeOff, weeklyHours } from "@/db/schema";
import { getSettings } from "@/lib/booking";
import { dateKeyInTz, formatDateShort, formatTime, minutesToHHMM, tzAbbrev } from "@/lib/time";
import { HoursEditor } from "@/components/admin/HoursEditor";
import { RulesForm } from "@/components/admin/RulesForm";
import { TimeOffManager } from "@/components/admin/TimeOffManager";

export const metadata: Metadata = { title: "Availability", robots: { index: false } };

export default async function AvailabilityPage() {
  const db = await getDb();
  const [settings, hours, off] = await Promise.all([
    getSettings(db),
    db.select().from(weeklyHours).orderBy(asc(weeklyHours.startMinute)),
    db.select().from(timeOff).where(gte(timeOff.endsAt, new Date())).orderBy(asc(timeOff.startsAt)),
  ]);
  const tz = settings.timezone;
  const byDay: Record<number, { start: string; end: string }[]> = {};
  for (const h of hours) (byDay[h.weekday] ??= []).push({ start: minutesToHHMM(h.startMinute), end: minutesToHHMM(h.endMinute === 1440 ? 1439 : h.endMinute) });
  const items = off.map((o) => {
    const allDay = o.endsAt.getTime() - o.startsAt.getTime() >= 86_400_000 - 3_600_000 && formatTime(o.startsAt, tz) === "12:00 AM";
    return { id: o.id, reason: o.reason, label: `${formatDateShort(o.startsAt, tz)}${allDay ? ", all day" : `, ${formatTime(o.startsAt, tz)} – ${formatTime(o.endsAt, tz)}`}` };
  });

  return (
    <div>
      <h1 className="text-4xl font-bold">Availability</h1>
      <p className="mt-2 max-w-2xl text-ink-2">Set when clients can book. All times are studio time ({tzAbbrev(new Date(), tz)}).</p>
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className="panel p-5 sm:p-6" aria-labelledby="hours-h">
          <h2 id="hours-h" className="text-2xl font-bold">Weekly opening hours</h2>
          <p className="mt-1 text-sm text-ink-2">Add a second range for a lunch break. Existing bookings aren&apos;t moved when hours change.</p>
          <div className="mt-3"><HoursEditor initial={byDay} /></div>
        </section>
        <div className="space-y-6">
          <section className="panel p-5 sm:p-6" aria-labelledby="off-h">
            <h2 id="off-h" className="text-2xl font-bold">Time off</h2>
            <div className="mt-3"><TimeOffManager items={items} minDate={dateKeyInTz(new Date(), tz)} /></div>
          </section>
          <section className="panel p-5 sm:p-6" aria-labelledby="rules-h">
            <h2 id="rules-h" className="text-2xl font-bold">Booking rules</h2>
            <div className="mt-3">
              <RulesForm initial={{ slotStepMinutes: settings.slotStepMinutes, minNoticeMinutes: settings.minNoticeMinutes, maxDaysAhead: settings.maxDaysAhead, maxActiveBookings: settings.maxActiveBookings }} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
