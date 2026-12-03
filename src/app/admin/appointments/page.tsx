import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/db/schema";
import { adminListAppointments, getSettings } from "@/lib/booking";
import { STATUS_LABEL, serviceColor } from "@/lib/format";
import { formatDateShort, formatTime } from "@/lib/time";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AdminApptRowActions } from "@/components/admin/AdminApptRowActions";

export const metadata: Metadata = { title: "Appointments", robots: { index: false } };

type SP = { scope?: string; status?: string; q?: string; page?: string };

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const scope = (["upcoming", "past", "all"] as const).find((s) => s === sp.scope) ?? "upcoming";
  const status = (APPOINTMENT_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as AppointmentStatus) : "any";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.min(500, Math.max(1, Number(sp.page) || 1));
  const db = await getDb();
  const [settings, { rows, hasMore }] = await Promise.all([getSettings(db), adminListAppointments(db, { scope, status, q: q || undefined, page })]);
  const tz = settings.timezone;
  const link = (over: Partial<SP>) => {
    const p = new URLSearchParams({ scope, status, ...(q ? { q } : {}), page: String(page), ...over } as Record<string, string>);
    return `/admin/appointments?${p}`;
  };

  return (
    <div>
      <h1 className="text-4xl font-bold">Appointments</h1>
      <nav aria-label="Time range" className="mt-6 flex gap-1 border-b border-line">
        {(["upcoming", "past", "all"] as const).map((s) => (
          <Link
            key={s}
            href={link({ scope: s, page: "1" })}
            aria-current={s === scope ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 font-semibold capitalize ${s === scope ? "border-harbor text-harbor" : "border-transparent text-ink-2 hover:text-ink"}`}
          >
            {s}
          </Link>
        ))}
      </nav>

      <form method="get" className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end" role="search">
        <input type="hidden" name="scope" value={scope} />
        <div className="flex-1">
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={q} className="input" placeholder="Client name, email or service" />
        </div>
        <div className="sm:w-48">
          <label htmlFor="status" className="label">Status</label>
          <select id="status" name="status" defaultValue={status} className="input">
            <option value="any">Any status</option>
            {APPOINTMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        </div>
        <button className="btn-primary">Apply</button>
        {q || status !== "any" ? (
          <Link href={`/admin/appointments?scope=${scope}`} className="btn-ghost">Clear</Link>
        ) : null}
      </form>

      {rows.length === 0 ? (
        <div className="mt-8 rounded-panel border border-dashed border-line-strong p-8 text-center text-ink-2">
          {q || status !== "any" ? "No appointments match these filters." : scope === "upcoming" ? "No upcoming appointments yet." : "No appointments here yet."}
        </div>
      ) : (
        <ul className="mt-6 space-y-2" aria-label="Appointments">
          {rows.map((a) => (
            <li key={a.id} className="panel grid gap-3 p-4 md:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1.2fr)] md:items-start">
              <div>
                <p className="font-semibold tabular">{formatDateShort(a.startsAt, tz)}</p>
                <p className="text-ink-2 tabular">{formatTime(a.startsAt, tz)} – {formatTime(a.endsAt, tz)}</p>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{a.customerName}</p>
                  <StatusBadge status={a.status} />
                </div>
                <p className="flex items-center gap-1.5 text-sm text-ink-2">
                  <span className={`size-2 rounded-full ${serviceColor(a.serviceColor).dot}`} aria-hidden /> {a.serviceName}
                </p>
                <p className="truncate text-sm text-ink-3">{a.customerEmail}</p>
                {a.notes ? <p className="mt-1 text-sm text-ink-2">Note: {a.notes}</p> : null}
              </div>
              <div className="md:justify-self-end">
                <AdminApptRowActions a={a} timezone={tz} maxDaysAhead={settings.maxDaysAhead} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {page > 1 || hasMore ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between">
          {page > 1 ? <Link className="btn-secondary btn-sm" href={link({ page: String(page - 1) })}>Previous page</Link> : <span />}
          <span className="text-sm text-ink-3">Page {page}</span>
          {hasMore ? <Link className="btn-secondary btn-sm" href={link({ page: String(page + 1) })}>Next page</Link> : <span />}
        </nav>
      ) : null}
    </div>
  );
}
