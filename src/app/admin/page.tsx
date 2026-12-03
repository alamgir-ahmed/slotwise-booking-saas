import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { adminStats, getSettings, listAppointmentsBetween } from "@/lib/booking";
import { formatPrice, serviceColor } from "@/lib/format";
import { addDays, formatDateLong, formatDateTime, formatTime, zonedInstant } from "@/lib/time";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AdminApptRowActions } from "@/components/admin/AdminApptRowActions";

export const metadata: Metadata = { title: "Studio overview", robots: { index: false } };

export default async function AdminOverview() {
  const db = await getDb();
  const settings = await getSettings(db);
  const stats = await adminStats(db);
  const tz = settings.timezone;
  const todays = await listAppointmentsBetween(db, stats.dayStart, stats.dayEnd);
  const nextUp = (await listAppointmentsBetween(db, stats.dayEnd, zonedInstant(addDays(stats.todayKey, 8), 0, tz))).filter((a) => a.status === "confirmed").slice(0, 6);

  const tiles = [
    { label: "Appointments today", value: String(stats.today) },
    { label: "Confirmed, next 7 days", value: String(stats.next7) },
    { label: "Expected takings, next 7 days", value: formatPrice(stats.revenue7) },
    { label: "Booked in the last 30 days", value: String(stats.booked30) },
    { label: "Cancelled in the last 30 days", value: String(stats.cancelled30) },
    { label: "Client accounts", value: String(stats.customers) },
  ];

  return (
    <div>
      <p className="text-sm font-semibold text-harbor">{settings.name}</p>
      <h1 className="mt-1 text-4xl font-bold">Studio overview</h1>
      <p className="mt-2 text-ink-2">{formatDateLong(new Date(), tz)}</p>

      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line md:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="bg-surface p-4 sm:p-5">
            <dt className="text-sm text-ink-2">{t.label}</dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular">{t.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="today">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="today" className="text-2xl font-bold">Today&apos;s schedule</h2>
            <Link href="/admin/calendar" className="text-sm font-semibold text-harbor hover:underline">
              Open calendar
            </Link>
          </div>
          {todays.length === 0 ? (
            <p className="mt-4 rounded-panel border border-dashed border-line-strong p-6 text-ink-2">Nothing booked today.</p>
          ) : (
            <ol className="mt-4 space-y-2">
              {todays.map((a) => (
                <li key={a.id} className="panel relative flex flex-col gap-3 overflow-hidden p-4 pl-5 sm:flex-row sm:items-start">
                  <span className={`absolute inset-y-0 left-0 w-1.5 ${serviceColor(a.serviceColor).dot}`} aria-hidden />
                  <div className="w-24 shrink-0 font-display text-lg font-bold tabular">{formatTime(a.startsAt, tz)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{a.customerName}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-sm text-ink-2">
                      {a.serviceName}, until {formatTime(a.endsAt, tz)}
                    </p>
                    {a.notes ? <p className="mt-1 text-sm text-ink-2">Note: {a.notes}</p> : null}
                    <div className="mt-2">
                      <AdminApptRowActions a={a} timezone={tz} maxDaysAhead={settings.maxDaysAhead} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="next">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="next" className="text-2xl font-bold">Coming up</h2>
            <Link href="/admin/appointments" className="text-sm font-semibold text-harbor hover:underline">
              All appointments
            </Link>
          </div>
          {nextUp.length === 0 ? (
            <p className="mt-4 text-ink-2">No confirmed appointments in the next week.</p>
          ) : (
            <ul className="panel mt-4 divide-y divide-line">
              {nextUp.map((a) => (
                <li key={a.id} className="flex items-start gap-3 p-4">
                  <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${serviceColor(a.serviceColor).dot}`} aria-hidden />
                  <div className="min-w-0">
                    <p className="font-semibold tabular">{formatDateTime(a.startsAt, tz)}</p>
                    <p className="truncate text-sm text-ink-2">
                      {a.customerName}, {a.serviceName}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
