import type { AppointmentView } from "@/lib/booking";
import { formatDuration, formatPrice, serviceColor } from "@/lib/format";
import { formatDateKey, dateKeyInTz, formatTime } from "@/lib/time";
import { StatusBadge } from "../ui/StatusBadge";
import type { ReactNode } from "react";

/** A ticket-like card: a date stub on the left, details on the right. */
export function AppointmentCard({ a, timezone, children }: { a: AppointmentView; timezone: string; children?: ReactNode }) {
  const key = dateKeyInTz(a.startsAt, timezone);
  const c = serviceColor(a.serviceColor);
  const cancelled = a.status === "cancelled";
  return (
    <article className={`flex overflow-hidden rounded-panel border border-line bg-surface ${cancelled ? "opacity-80" : ""}`} aria-label={`${a.serviceName}, ${formatDateKey(key, { weekday: "long", month: "long", day: "numeric" })} at ${formatTime(a.startsAt, timezone)}`}>
      <div className={`flex w-20 shrink-0 flex-col items-center justify-center border-r border-dashed border-line-strong px-2 py-4 sm:w-24 ${cancelled ? "hatch bg-sunk" : c.soft}`}>
        <span className="text-xs font-semibold text-ink-2">{formatDateKey(key, { month: "short" })}</span>
        <span className="font-display text-3xl font-bold leading-none tabular">{formatDateKey(key, { day: "numeric" })}</span>
        <span className="mt-1 text-xs font-semibold text-ink-2">{formatDateKey(key, { weekday: "short" })}</span>
      </div>
      <div className="min-w-0 flex-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold">{a.serviceName}</h3>
            <p className="text-ink-2 tabular">
              {formatTime(a.startsAt, timezone)} – {formatTime(a.endsAt, timezone)}
              <span className="text-ink-3"> ({formatDuration(a.durationMinutes)}, {formatPrice(a.priceCents)})</span>
            </p>
          </div>
          <StatusBadge status={a.status} />
        </div>
        {a.notes ? <p className="mt-2 text-sm text-ink-2">Your note: {a.notes}</p> : null}
        {cancelled && a.cancelledBy ? (
          <p className="mt-2 text-sm text-ink-3">
            Cancelled by {a.cancelledBy === "admin" ? "the studio" : "you"}
            {a.cancelReason ? `: ${a.cancelReason}` : "."}
          </p>
        ) : null}
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    </article>
  );
}
