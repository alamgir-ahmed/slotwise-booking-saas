"use client";
import { useState } from "react";
import type { AppointmentView } from "@/lib/booking";
import { formatDuration, formatPrice, serviceColor } from "@/lib/format";
import { Dialog } from "../ui/Dialog";
import { StatusBadge } from "../ui/StatusBadge";
import { AdminApptRowActions } from "./AdminApptRowActions";

export function CalendarEvent({ a, timezone, maxDaysAhead, top, height }: { a: AppointmentView; timezone: string; maxDaysAhead: number; top: number; height: number }) {
  const [open, setOpen] = useState(false);
  const c = serviceColor(a.serviceColor);
  const t = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" });
  const long = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "long", month: "long", day: "numeric" });
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ top: `${top}%`, height: `${height}%` }}
        className={`absolute inset-x-0.5 overflow-hidden rounded-[6px] border-l-[3px] ${c.bar} ${c.soft} px-1.5 py-0.5 text-left text-[0.72rem] leading-tight text-ink hover:brightness-[0.97]`}
      >
        <span className="block font-semibold tabular">{t.format(a.startsAt)}</span>
        <span className="block truncate">{a.customerName}</span>
        <span className="block truncate text-ink-2">{a.serviceName}</span>
        {a.status !== "confirmed" ? <span className="sr-only">, {a.status === "no_show" ? "no-show" : a.status}</span> : null}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={a.serviceName}>
        <div className="space-y-1 text-ink-2">
          <p className="text-ink">
            <strong>{long.format(a.startsAt)}</strong>, {t.format(a.startsAt)} – {t.format(a.endsAt)}
          </p>
          <p>
            {formatDuration(a.durationMinutes)}, {formatPrice(a.priceCents)}
          </p>
          <p className="pt-2 text-ink">
            <strong>{a.customerName}</strong>
          </p>
          <p>
            <a className="text-harbor underline" href={`mailto:${a.customerEmail}`}>{a.customerEmail}</a>
            {a.customerPhone ? `, ${a.customerPhone}` : ""}
          </p>
          {a.notes ? <p className="pt-1">Note: {a.notes}</p> : null}
          <div className="pt-2"><StatusBadge status={a.status} /></div>
        </div>
        <div className="mt-5 border-t border-line pt-4">
          <AdminApptRowActions a={a} timezone={timezone} maxDaysAhead={maxDaysAhead} />
        </div>
      </Dialog>
    </>
  );
}
