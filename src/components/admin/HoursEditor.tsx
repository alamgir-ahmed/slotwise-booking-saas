"use client";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

type Iv = { start: string; end: string };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WD = [1, 2, 3, 4, 5, 6, 0];

export function HoursEditor({ initial }: { initial: Record<number, Iv[]> }) {
  const router = useRouter();
  const [days, setDays] = useState<Record<number, Iv[]>>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const update = (wd: number, fn: (xs: Iv[]) => Iv[]) => {
    setDays((d) => ({ ...d, [wd]: fn(d[wd] ?? []) }));
    setDirty(true);
    setMsg(null);
  };

  async function save() {
    setBusy(true);
    const r = await api("/api/admin/hours", { method: "PUT", body: { days: WD.map((wd) => ({ weekday: wd, intervals: days[wd] ?? [] })) } });
    setBusy(false);
    if (r.ok) {
      setMsg({ tone: "success", text: "Opening hours saved. New bookings follow them right away." });
      setDirty(false);
      router.refresh();
    } else {
      const f = r.error.fields ? Object.entries(r.error.fields)[0] : null;
      const idx = f ? Number(f[0].split(".")[1]) : NaN;
      setMsg({ tone: "error", text: f ? `${Number.isNaN(idx) ? "" : DAYS[WD.indexOf(WD[idx])] + ": "}${f[1]}` : r.error.message });
    }
  }

  return (
    <div>
      <ul className="divide-y divide-line">
        {WD.map((wd, i) => {
          const ivs = days[wd] ?? [];
          return (
            <li key={wd} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr] sm:items-start">
              <div className="flex items-center gap-2 pt-2">
                <input
                  id={`open-${wd}`}
                  type="checkbox"
                  className="size-4 accent-harbor"
                  checked={ivs.length > 0}
                  onChange={(e) => update(wd, () => (e.target.checked ? [{ start: "09:00", end: "17:00" }] : []))}
                />
                <label htmlFor={`open-${wd}`} className="font-semibold">{DAYS[i]}</label>
              </div>
              <div className="space-y-2">
                {ivs.length === 0 ? <p className="pt-2 text-sm text-ink-3">Closed</p> : null}
                {ivs.map((iv, j) => (
                  <div key={j} className="flex flex-wrap items-center gap-2">
                    <label className="sr-only" htmlFor={`s-${wd}-${j}`}>{DAYS[i]} range {j + 1} opens</label>
                    <input id={`s-${wd}-${j}`} type="time" step={900} className="input w-32" value={iv.start} onChange={(e) => update(wd, (xs) => xs.map((x, k) => (k === j ? { ...x, start: e.target.value } : x)))} />
                    <span className="text-ink-3">to</span>
                    <label className="sr-only" htmlFor={`e-${wd}-${j}`}>{DAYS[i]} range {j + 1} closes</label>
                    <input id={`e-${wd}-${j}`} type="time" step={900} className="input w-32" value={iv.end} onChange={(e) => update(wd, (xs) => xs.map((x, k) => (k === j ? { ...x, end: e.target.value } : x)))} />
                    <button type="button" className="btn-ghost btn-sm px-2" aria-label={`Remove ${DAYS[i]} range ${j + 1}`} onClick={() => update(wd, (xs) => xs.filter((_, k) => k !== j))}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                ))}
                {ivs.length > 0 && ivs.length < 4 ? (
                  <button type="button" className="btn-ghost btn-sm" onClick={() => update(wd, (xs) => [...xs, { start: xs[xs.length - 1]?.end ?? "13:00", end: "18:00" }])}>
                    <Plus className="size-4" aria-hidden /> Add a break / second range
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {msg ? <div className="mt-3"><Notice tone={msg.tone} live>{msg.text}</Notice></div> : null}
      <button type="button" className="btn-primary mt-4" disabled={busy || !dirty} onClick={save}>
        {busy ? <Spinner /> : null}
        Save opening hours
      </button>
    </div>
  );
}
