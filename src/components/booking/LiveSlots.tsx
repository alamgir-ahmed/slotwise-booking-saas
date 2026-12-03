"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDuration } from "@/lib/format";
import { SlotPicker } from "./SlotPicker";

type S = { id: string; name: string; durationMinutes: number };

/** The landing-page hero: real availability from the API, not a picture of it. */
export function LiveSlots({ services, timezone, maxDaysAhead, businessName }: { services: S[]; timezone: string; maxDaysAhead: number; businessName: string }) {
  const router = useRouter();
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [start, setStart] = useState<string | null>(null);
  if (!services.length) return null;
  return (
    <div className="panel p-4 shadow-[0_30px_60px_-35px_rgb(15_92_110/0.55)] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-lg font-bold">{businessName}</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-fern-50 px-2.5 py-1 text-xs font-semibold text-fern">
          <span className="size-1.5 rounded-full bg-fern" aria-hidden /> Live availability
        </span>
      </div>
      <label htmlFor="hero-service" className="label mt-3">Service</label>
      <select
        id="hero-service"
        className="input"
        value={serviceId}
        onChange={(e) => {
          setServiceId(e.target.value);
          setStart(null);
        }}
      >
        {services.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({formatDuration(s.durationMinutes)})
          </option>
        ))}
      </select>
      <div className="mt-4">
        <SlotPicker key={serviceId} serviceId={serviceId} timezone={timezone} maxDaysAhead={maxDaysAhead} value={start} onChange={setStart} slotsMinHeight="min-h-[26rem]" />
      </div>
      <button
        type="button"
        className="btn-primary mt-4 w-full"
        disabled={!start}
        onClick={() => start && router.push(`/book?service=${serviceId}&start=${encodeURIComponent(start)}`)}
      >
        {start ? "Continue with this time" : "Pick a time to continue"}
      </button>
    </div>
  );
}
