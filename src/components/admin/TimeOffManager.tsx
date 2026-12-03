"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

type Off = { id: string; label: string; reason: string };

export function TimeOffManager({ items, minDate }: { items: Off[]; minDate: string }) {
  const router = useRouter();
  const [allDay, setAllDay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = { date: String(f.get("date") ?? ""), allDay, start: allDay ? undefined : String(f.get("start")), end: allDay ? undefined : String(f.get("end")), reason: String(f.get("reason") ?? "") };
    if (!body.date) return setMsg({ tone: "error", text: "Choose a date." });
    setBusy(true);
    const r = await api("/api/admin/time-off", { method: "POST", body });
    setBusy(false);
    if (r.ok) {
      setMsg({ tone: "success", text: "Time off added. Those times are no longer bookable." });
      form.reset();
      setAllDay(true);
      router.refresh();
    } else setMsg({ tone: "error", text: r.error.fields ? Object.values(r.error.fields)[0] : r.error.message });
  }

  async function remove(id: string) {
    const r = await api(`/api/admin/time-off/${id}`, { method: "DELETE" });
    if (r.ok) {
      setMsg({ tone: "success", text: "Time off removed. Those times are bookable again." });
      router.refresh();
    } else setMsg({ tone: "error", text: r.error.message });
  }

  return (
    <div>
      {items.length === 0 ? (
        <p className="text-sm text-ink-2">No time off planned.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((o) => (
            <li key={o.id} className="hatch flex items-center justify-between gap-3 rounded-control border border-line p-1">
              <div className="rounded-[7px] bg-surface px-3 py-2">
                <p className="font-semibold">{o.label}</p>
                {o.reason ? <p className="text-sm text-ink-2">{o.reason}</p> : null}
              </div>
              <button type="button" className="btn-secondary btn-sm mr-1" onClick={() => remove(o.id)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-5 space-y-3 border-t border-line pt-5" noValidate>
        <h3 className="font-display text-lg font-bold">Add time off</h3>
        <div>
          <label htmlFor="off-date" className="label">Date</label>
          <input id="off-date" name="date" type="date" min={minDate} className="input" required />
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-harbor" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          All day
        </label>
        {!allDay ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="off-start" className="label">From</label>
              <input id="off-start" name="start" type="time" step={900} defaultValue="12:00" className="input" />
            </div>
            <div>
              <label htmlFor="off-end" className="label">To</label>
              <input id="off-end" name="end" type="time" step={900} defaultValue="14:00" className="input" />
            </div>
          </div>
        ) : null}
        <div>
          <label htmlFor="off-reason" className="label">Reason <span className="font-normal text-ink-3">(only staff see this)</span></label>
          <input id="off-reason" name="reason" maxLength={120} className="input" placeholder="e.g. Conference" />
        </div>
        {msg ? <Notice tone={msg.tone} live>{msg.text}</Notice> : null}
        <button className="btn-primary" disabled={busy}>
          {busy ? <Spinner /> : null}
          Add time off
        </button>
      </form>
    </div>
  );
}
