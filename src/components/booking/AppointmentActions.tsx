"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { Dialog } from "../ui/Dialog";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";
import { SlotPicker } from "./SlotPicker";

export type ActionAppt = { id: string; serviceId: string; serviceName: string; startsAt: string; customerName?: string };

/** Reschedule + cancel buttons with their dialogs. Used by clients and by the admin. */
export function AppointmentActions({
  appt,
  timezone,
  maxDaysAhead,
  admin = false,
  locked = false,
  lockedMessage,
}: {
  appt: ActionAppt;
  timezone: string;
  maxDaysAhead: number;
  admin?: boolean;
  locked?: boolean;
  lockedMessage?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"reschedule" | "cancel" | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);

  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const initialDate = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(appt.startsAt));
  const close = () => {
    setMode(null);
    setStart(null);
    setReason("");
    setError(null);
  };

  async function submit() {
    setBusy(true);
    setError(null);
    const body = mode === "cancel" ? { action: "cancel", reason } : { action: "reschedule", startsAt: start };
    const r = await api(`/api/bookings/${appt.id}`, { method: "PATCH", body });
    setBusy(false);
    if (!r.ok) {
      setError(r.error.message);
      if (r.error.code === "slot_taken") {
        setStart(null);
        setRefreshKey((k) => k + 1);
      }
      return;
    }
    setFlash(mode === "cancel" ? "Appointment cancelled." : `Moved to ${fmt.format(new Date(start!))}.`);
    close();
    window.dispatchEvent(new Event("slotwise:changed"));
    router.refresh();
  }

  if (locked) return <p className="text-sm text-ink-3">{lockedMessage}</p>;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => setMode("reschedule")}>
          Reschedule
        </button>
        <button type="button" className="btn-ghost btn-sm text-danger hover:text-danger" onClick={() => setMode("cancel")}>
          Cancel
        </button>
      </div>
      {flash ? (
        <p className="mt-2 text-sm font-medium text-fern" role="status">
          {flash}
        </p>
      ) : null}

      <Dialog open={mode === "reschedule"} onClose={close} title={`Reschedule ${appt.serviceName}`} wide>
        <p className="mb-4 text-sm text-ink-2">
          {admin && appt.customerName ? `${appt.customerName}, currently ` : "Currently "}
          <strong className="text-ink">{fmt.format(new Date(appt.startsAt))}</strong>. Choose a new time{admin ? "; the client will get a notification." : "."}
        </p>
        <SlotPicker serviceId={appt.serviceId} timezone={timezone} maxDaysAhead={maxDaysAhead} excludeId={appt.id} currentStart={appt.startsAt} value={start} onChange={setStart} initialDate={initialDate} refreshKey={refreshKey} />
        {error ? (
          <div className="mt-4">
            <Notice tone="error" live>
              {error}
            </Notice>
          </div>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={close}>
            Keep current time
          </button>
          <button type="button" className="btn-primary" disabled={!start || busy} onClick={submit}>
            {busy ? <Spinner /> : null}
            {start ? `Move to ${fmt.format(new Date(start))}` : "Choose a new time"}
          </button>
        </div>
      </Dialog>

      <Dialog open={mode === "cancel"} onClose={close} title="Cancel this appointment?">
        <p className="text-sm text-ink-2">
          {appt.serviceName}, {fmt.format(new Date(appt.startsAt))}
          {admin && appt.customerName ? ` with ${appt.customerName}` : ""}. The time will open up for others{admin ? " and the client will be notified" : ""}.
        </p>
        <label htmlFor={`reason-${appt.id}`} className="label mt-4">
          Reason <span className="font-normal text-ink-3">(optional)</span>
        </label>
        <input id={`reason-${appt.id}`} className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        {error ? (
          <div className="mt-4">
            <Notice tone="error" live>
              {error}
            </Notice>
          </div>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={close}>
            Keep appointment
          </button>
          <button type="button" className="btn-danger" disabled={busy} onClick={submit}>
            {busy ? <Spinner /> : null}
            Cancel appointment
          </button>
        </div>
      </Dialog>
    </div>
  );
}
