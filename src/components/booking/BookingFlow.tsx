"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, Clock } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client";
import { formatDuration, formatPrice, serviceColor } from "@/lib/format";
import { SlotPicker } from "./SlotPicker";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

export type ServiceDto = { id: string; name: string; description: string; durationMinutes: number; priceCents: number; color: string };

export function BookingFlow({
  services,
  timezone,
  tzLabel,
  maxDaysAhead,
  minNoticeMinutes,
  signedIn,
  role,
  initialServiceId,
  initialStart,
}: {
  services: ServiceDto[];
  timezone: string;
  tzLabel: string;
  maxDaysAhead: number;
  minNoticeMinutes: number;
  signedIn: boolean;
  role: "customer" | "admin" | null;
  initialServiceId?: string;
  initialStart?: string;
}) {
  const router = useRouter();
  const [serviceId, setServiceId] = useState<string | null>(services.some((s) => s.id === initialServiceId) ? initialServiceId! : null);
  const [start, setStart] = useState<string | null>(serviceId && initialStart ? initialStart : null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [done, setDone] = useState<{ start: string; service: ServiceDto } | null>(null);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const fmtLong = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "long", month: "long", day: "numeric" });
  const fmtTime = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" });
  const initialDate = initialStart ? new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(initialStart)) : undefined;

  async function book() {
    if (!service || !start) return;
    if (!signedIn) {
      const next = `/book?service=${service.id}&start=${encodeURIComponent(start)}`;
      router.push(`/register?next=${encodeURIComponent(next)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await api("/api/bookings", { method: "POST", body: { serviceId: service.id, startsAt: start, notes } });
    setBusy(false);
    if (r.ok) {
      setDone({ start, service });
      window.dispatchEvent(new Event("slotwise:changed"));
      return;
    }
    setError(r.error.message);
    if (r.error.code === "slot_taken" || r.error.code === "slot_unavailable") {
      setStart(null);
      setRefreshKey((k) => k + 1);
    }
  }

  if (done) {
    const s = new Date(done.start);
    return (
      <div className="panel mx-auto max-w-xl p-6 text-center sm:p-10" role="status">
        <CalendarCheck className="mx-auto size-10 text-fern" aria-hidden />
        <h2 className="mt-4 text-3xl font-bold">You&apos;re booked</h2>
        <p className="mt-3 text-ink-2">
          {done.service.name} on {fmtLong.format(s)} at {fmtTime.format(s)} ({tzLabel}). We&apos;ve added it to your appointments and sent you a notification.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/dashboard" className="btn-primary">
            View my appointments
          </Link>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setDone(null);
              setStart(null);
              setNotes("");
              setRefreshKey((k) => k + 1);
            }}
          >
            Book another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-labelledby="step-service" className="space-y-3">
        <h2 id="step-service" className="text-xl font-bold">
          <span className="mr-2 text-ink-3">1</span>Choose a service
        </h2>
        {services.length === 0 ? (
          <Notice>No services are open for booking right now.</Notice>
        ) : (
          <ul className="space-y-2" role="list">
            {services.map((s) => {
              const selected = s.id === serviceId;
              const c = serviceColor(s.color);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (selected) return;
                      setServiceId(s.id);
                      setStart(null);
                      setError(null);
                    }}
                    className={`w-full rounded-panel border p-4 text-left transition-colors ${selected ? "border-harbor bg-harbor-50 shadow-[inset_0_0_0_1px_var(--color-harbor)]" : "border-line bg-surface hover:border-line-strong"}`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-2.5">
                        <span className={`size-2.5 shrink-0 rounded-full ${c.dot}`} aria-hidden />
                        <span className="font-semibold">{s.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold tabular">{formatPrice(s.priceCents)}</span>
                    </span>
                    <span className="mt-1 block pl-5 text-sm text-ink-2">{s.description}</span>
                    <span className="mt-2 flex items-center gap-1.5 pl-5 text-sm text-ink-3">
                      <Clock className="size-3.5" aria-hidden /> {formatDuration(s.durationMinutes)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="step-time" className="panel p-4 sm:p-6">
        <h2 id="step-time" className="text-xl font-bold">
          <span className="mr-2 text-ink-3">2</span>Pick a time
        </h2>
        <p className="mt-1 text-sm text-ink-3">
          Times shown in studio time ({tzLabel}). Book at least {Math.round(minNoticeMinutes / 60)} hours ahead.
        </p>
        <div className="mt-4">
          {service ? (
            <SlotPicker
              key={service.id}
              serviceId={service.id}
              timezone={timezone}
              maxDaysAhead={maxDaysAhead}
              value={start}
              onChange={(v) => {
                setStart(v);
                setError(null);
              }}
              initialDate={initialDate}
              refreshKey={refreshKey}
            />
          ) : (
            <div className="hatch grid min-h-60 place-items-center rounded-control border border-dashed border-line-strong p-6 text-center text-ink-2">
              <p className="max-w-xs rounded-control bg-surface px-3 py-2">Choose a service to see open times.</p>
            </div>
          )}
        </div>

        <div className="mt-6 border-t border-line pt-5">
          <h2 className="text-xl font-bold">
            <span className="mr-2 text-ink-3">3</span>Confirm
          </h2>
          {service && start ? (
            <p className="mt-2 text-ink">
              <strong>{service.name}</strong>, {fmtLong.format(new Date(start))} at <strong className="tabular">{fmtTime.format(new Date(start))}</strong>
              <span className="text-ink-3"> ({formatDuration(service.durationMinutes)}, {formatPrice(service.priceCents)}, paid at the studio)</span>
            </p>
          ) : (
            <p className="mt-2 text-sm text-ink-3">Your choice will appear here.</p>
          )}
          {signedIn && role === "customer" ? (
            <div className="mt-4">
              <label htmlFor="notes" className="label">
                Anything we should know? <span className="font-normal text-ink-3">(optional)</span>
              </label>
              <textarea id="notes" className="input min-h-20 py-2" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="For example: an injury, or a preference for a particular therapist." />
            </div>
          ) : null}
          {error ? (
            <div className="mt-4">
              <Notice tone="error" live>
                {error}
              </Notice>
            </div>
          ) : null}
          {role === "admin" ? (
            <div className="mt-4">
              <Notice>You&apos;re signed in as the studio. Bookings are made from a client account; sign in as a client to book.</Notice>
            </div>
          ) : (
            <button type="button" className="btn-primary mt-4 w-full sm:w-auto" disabled={!service || !start || busy} onClick={book}>
              {busy ? <Spinner /> : null}
              {signedIn ? (busy ? "Booking…" : "Book appointment") : "Continue to create account"}
            </button>
          )}
          {!signedIn ? (
            <p className="mt-2 text-sm text-ink-3">
              Already have an account?{" "}
              <Link className="font-semibold text-harbor underline" href={`/login?next=${encodeURIComponent(service && start ? `/book?service=${service.id}&start=${encodeURIComponent(start)}` : "/book")}`}>
                Sign in
              </Link>
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
