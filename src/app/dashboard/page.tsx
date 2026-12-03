import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { getDb } from "@/db";
import { pageUser } from "@/lib/auth";
import { getSettings, listCustomerAppointments } from "@/lib/booking";
import { nowMs, tzAbbrev } from "@/lib/time";
import { AppointmentCard } from "@/components/booking/AppointmentCard";
import { AppointmentActions } from "@/components/booking/AppointmentActions";

export const metadata: Metadata = { title: "My appointments", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await pageUser("/dashboard");
  if (user.role === "admin") redirect("/admin");
  const db = await getDb();
  const [all, settings] = await Promise.all([listCustomerAppointments(db, user.id), getSettings(db)]);
  const now = nowMs();
  const upcoming = all.filter((a) => a.status === "confirmed" && a.startsAt.getTime() >= now);
  const past = all.filter((a) => !(a.status === "confirmed" && a.startsAt.getTime() >= now)).reverse();
  const noticeMs = settings.minNoticeMinutes * 60_000;
  const hours = Math.round(settings.minNoticeMinutes / 60);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-harbor">Hi {user.name.split(" ")[0]}</p>
          <h1 className="mt-1 text-4xl font-bold">My appointments</h1>
          <p className="mt-2 text-ink-2">
            Times are in studio time ({tzAbbrev(new Date(), settings.timezone)}). Change or cancel online up to {hours} hours before.
          </p>
        </div>
        <Link href="/book" className="btn-primary">
          <CalendarPlus className="size-4" aria-hidden /> Book an appointment
        </Link>
      </div>

      <section aria-labelledby="upcoming" className="mt-10">
        <h2 id="upcoming" className="text-2xl font-bold">
          Upcoming <span className="text-ink-3 tabular">({upcoming.length})</span>
        </h2>
        {upcoming.length === 0 ? (
          <div className="hatch mt-4 rounded-panel border border-dashed border-line-strong p-8 text-center">
            <div className="mx-auto max-w-sm rounded-control bg-surface p-4">
              <p className="font-semibold">No upcoming appointments</p>
              <p className="mt-1 text-sm text-ink-2">When you book, your appointments show up here.</p>
              <Link href="/book" className="btn-primary btn-sm mt-3">
                Find a time
              </Link>
            </div>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {upcoming.map((a) => (
              <li key={a.id}>
                <AppointmentCard a={a} timezone={settings.timezone}>
                  <AppointmentActions
                    appt={{ id: a.id, serviceId: a.serviceId, serviceName: a.serviceName, startsAt: a.startsAt.toISOString() }}
                    timezone={settings.timezone}
                    maxDaysAhead={settings.maxDaysAhead}
                    locked={a.startsAt.getTime() - now < noticeMs}
                    lockedMessage={`Starting within ${hours} hours, so it can't be changed online. Call the studio if your plans change.`}
                  />
                </AppointmentCard>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="history" className="mt-12">
        <h2 id="history" className="text-2xl font-bold">
          History <span className="text-ink-3 tabular">({past.length})</span>
        </h2>
        {past.length === 0 ? (
          <p className="mt-3 text-ink-2">Past and cancelled appointments will appear here.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {past.map((a) => (
              <li key={a.id}>
                <AppointmentCard a={a} timezone={settings.timezone} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
