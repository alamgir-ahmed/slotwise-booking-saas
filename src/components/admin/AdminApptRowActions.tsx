import type { AppointmentView } from "@/lib/booking";
import { nowMs } from "@/lib/time";
import { AppointmentActions } from "../booking/AppointmentActions";
import { StatusActions } from "./StatusActions";

export function AdminApptRowActions({ a, timezone, maxDaysAhead }: { a: AppointmentView; timezone: string; maxDaysAhead: number }) {
  if (a.status === "cancelled") return <span className="text-sm text-ink-3">{a.cancelReason ? `Reason: ${a.cancelReason}` : "No actions"}</span>;
  const started = a.startsAt.getTime() <= nowMs();
  if (started) return <StatusActions id={a.id} status={a.status} />;
  return (
    <AppointmentActions
      admin
      appt={{ id: a.id, serviceId: a.serviceId, serviceName: a.serviceName, startsAt: a.startsAt.toISOString(), customerName: a.customerName }}
      timezone={timezone}
      maxDaysAhead={maxDaysAhead}
    />
  );
}
