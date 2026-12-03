"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { addDays, daysBetween, formatDateKey, type DateKey } from "@/lib/time";
import { Spinner } from "../ui/Spinner";

type DaySummary = { date: DateKey; status: "ok" | "closed" | "before_today" | "too_far"; open: number };
type SlotDto = { start: string; end: string; state: "open" | "taken" | "past" };

export function todayIn(tz: string): DateKey {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const STRIP = 7;

export function SlotPicker({
  serviceId,
  timezone,
  maxDaysAhead,
  excludeId,
  currentStart,
  value,
  onChange,
  initialDate,
  refreshKey = 0,
  slotsMinHeight = "min-h-48",
}: {
  serviceId: string;
  timezone: string;
  maxDaysAhead: number;
  excludeId?: string;
  /** While rescheduling: the appointment's current start, shown as "Current" and not selectable. */
  currentStart?: string;
  value: string | null;
  onChange: (startIso: string | null) => void;
  initialDate?: DateKey;
  refreshKey?: number;
  /** Space reserved for the time grid, so content below doesn't jump while times load. */
  slotsMinHeight?: string;
}) {
  const today = useMemo(() => todayIn(timezone), [timezone]);
  const [stripStart, setStripStart] = useState<DateKey>(initialDate ?? today);
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(initialDate ?? null);
  const [summary, setSummary] = useState<DaySummary[] | null>(null);
  const [slots, setSlots] = useState<SlotDto[] | null>(null);
  const [dayStatus, setDayStatus] = useState<string>("ok");
  const [error, setError] = useState<string | null>(null);

  // Week strip: how many open times each day has.
  useEffect(() => {
    const ctrl = new AbortController();
    api<{ days: DaySummary[] }>(`/api/availability/summary?serviceId=${serviceId}&from=${stripStart}&days=${STRIP}${excludeId ? `&exclude=${excludeId}` : ""}`, { signal: ctrl.signal }).then((r) => {
      if (r.ok) {
        setSummary(r.data.days);
        setError(null);
        // Auto-select the first day with open times when nothing is chosen yet.
        setSelectedDate((cur) => cur ?? r.data.days.find((d) => d.open > 0)?.date ?? r.data.days[0].date);
      } else if (r.error.code !== "aborted") setError(r.error.message);
    });
    return () => ctrl.abort();
  }, [serviceId, stripStart, excludeId, refreshKey]);

  // Slots for the chosen day.
  useEffect(() => {
    if (!selectedDate) return;
    const ctrl = new AbortController();
    const ex = excludeId ? `&exclude=${excludeId}` : "";
    api<{ slots: SlotDto[]; status: string }>(`/api/availability?serviceId=${serviceId}&date=${selectedDate}${ex}`, { signal: ctrl.signal }).then((r) => {
      if (r.ok) {
        setSlots(r.data.slots);
        setDayStatus(r.data.status);
        setError(null);
      } else if (r.error.code !== "aborted") setError(r.error.message);
    });
    return () => ctrl.abort();
  }, [serviceId, selectedDate, excludeId, refreshKey]);

  const lastDay = addDays(today, maxDaysAhead);
  const canPrev = daysBetween(today, stripStart) > 0;
  const canNext = daysBetween(addDays(stripStart, STRIP), lastDay) >= 0;
  const visible = (slots ?? []).filter((s) => s.state !== "past");
  const groups = groupByPart(visible, timezone);
  const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" });

  function pickDate(d: DateKey) {
    if (d === selectedDate) return;
    setSlots(null);
    setSelectedDate(d);
    onChange(null);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-lg font-semibold" aria-live="polite">
          {formatDateKey(stripStart, { month: "long", year: "numeric" })}
        </p>
        <div className="flex gap-1">
          <button type="button" className="btn-secondary btn-sm px-2" disabled={!canPrev} onClick={() => { setSummary(null); setStripStart(addDays(stripStart, -STRIP)); }} aria-label="Previous week">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" className="btn-secondary btn-sm px-2" disabled={!canNext} onClick={() => { setSummary(null); setStripStart(addDays(stripStart, STRIP)); }} aria-label="Next week">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1.5" role="group" aria-label="Choose a day">
        {Array.from({ length: STRIP }, (_, i) => addDays(stripStart, i)).map((d) => {
          const info = summary?.find((s) => s.date === d);
          const selected = d === selectedDate;
          const disabled = !info || info.status !== "ok";
          const sub = !info ? "…" : info.status === "closed" ? "Closed" : info.status !== "ok" ? "–" : info.open === 0 ? "Full" : `${info.open} open`;
          return (
            <button
              key={d}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              title={formatDateKey(d, { weekday: "long", month: "long", day: "numeric" })}
              onClick={() => pickDate(d)}
              className={`flex flex-col items-center rounded-control border px-0.5 py-2 transition-colors ${
                selected
                  ? "border-harbor bg-harbor text-white"
                  : disabled
                    ? "border-line bg-sunk/60 text-ink-3"
                    : info?.open === 0
                      ? "hatch border-line bg-surface text-ink-2 hover:border-line-strong"
                      : "border-line bg-surface hover:border-harbor"
              }`}
            >
              <span className={`text-[0.7rem] font-semibold ${selected ? "text-white/85" : "text-ink-3"}`}>{formatDateKey(d, { weekday: "short" })}</span>
              <span className="font-display text-xl font-bold leading-tight tabular">{formatDateKey(d, { day: "numeric" })}</span>
              <span className={`block min-h-[1.1rem] text-[0.68rem] leading-tight ${selected ? "text-white/90" : ""}`}>{sub}</span>
            </button>
          );
        })}
      </div>

      <div className={`mt-5 ${slotsMinHeight}`} aria-live="polite" aria-busy={slots === null}>
        {error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : slots === null ? (
          <p className="flex items-center gap-2 text-sm text-ink-3">
            <Spinner /> Checking open times…
          </p>
        ) : dayStatus === "closed" ? (
          <p className="text-sm text-ink-2">The studio is closed this day. Choose another day.</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-ink-2">No more times left on this day. Choose another day.</p>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <fieldset key={g.label}>
                <legend className="mb-2 text-sm font-semibold text-ink-2">{g.label}</legend>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-5">
                  {g.slots.map((s) => {
                    const t = timeFmt.format(new Date(s.start));
                    const selected = value === s.start;
                    if (currentStart && new Date(currentStart).getTime() === new Date(s.start).getTime())
                      return (
                        <span key={s.start} className="flex min-h-11 flex-col items-center justify-center rounded-chip border-2 border-dashed border-harbor/50 bg-harbor-50 text-sm font-semibold leading-tight text-harbor-600 tabular">
                          {t}
                          <span className="text-[0.65rem] font-medium">Current<span className="sr-only"> time</span></span>
                        </span>
                      );
                    if (s.state === "taken")
                      return (
                        <span key={s.start} className="hatch flex min-h-11 items-center justify-center rounded-chip border border-line text-sm text-ink-3 line-through decoration-ink-3/60 tabular">
                          {t}
                          <span className="sr-only"> (taken)</span>
                        </span>
                      );
                    return (
                      <button
                        key={s.start}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onChange(selected ? null : s.start)}
                        className={`min-h-11 rounded-chip border text-sm font-semibold tabular transition-colors ${
                          selected ? "border-[#c98a12] bg-marigold text-ink shadow-[inset_0_0_0_1px_#c98a12]" : "border-harbor/35 bg-surface text-harbor-600 hover:border-harbor hover:bg-harbor-50"
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-ink-3" aria-label="Legend">
              <li className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] border border-harbor/40 bg-surface" aria-hidden /> Open</li>
              <li className="flex items-center gap-1.5"><span className="size-3 rounded-[3px] bg-marigold" aria-hidden /> Your pick</li>
              <li className="flex items-center gap-1.5"><span className="hatch size-3 rounded-[3px] border border-line" aria-hidden /> Taken</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function groupByPart(slots: SlotDto[], tz: string) {
  const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" });
  const out: { label: string; slots: SlotDto[] }[] = [
    { label: "Morning", slots: [] },
    { label: "Afternoon", slots: [] },
    { label: "Evening", slots: [] },
  ];
  for (const s of slots) {
    const h = Number(hourFmt.format(new Date(s.start)));
    out[h < 12 ? 0 : h < 17 ? 1 : 2].slots.push(s);
  }
  return out.filter((g) => g.slots.length);
}
