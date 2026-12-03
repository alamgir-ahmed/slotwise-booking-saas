"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

type Rules = { slotStepMinutes: number; minNoticeMinutes: number; maxDaysAhead: number; maxActiveBookings: number };

export function RulesForm({ initial }: { initial: Rules }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      slotStepMinutes: Number(f.get("slotStepMinutes")),
      minNoticeMinutes: Math.round(Number(f.get("minNoticeHours")) * 60),
      maxDaysAhead: Number(f.get("maxDaysAhead")),
      maxActiveBookings: Number(f.get("maxActiveBookings")),
    };
    setBusy(true);
    setMsg(null);
    const r = await api("/api/admin/settings", { method: "PUT", body });
    setBusy(false);
    if (r.ok) {
      setErrors({});
      setMsg({ tone: "success", text: "Booking rules saved." });
      router.refresh();
    } else {
      const fe = { ...(r.error.fields ?? {}) };
      if (fe.minNoticeMinutes) fe.minNoticeHours = "Use 0 to 168 hours.";
      setErrors(fe);
      setMsg({ tone: "error", text: r.error.message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="f-step" className="label">Start times every</label>
        <select id="f-step" name="slotStepMinutes" defaultValue={initial.slotStepMinutes} className="input">
          {[5, 10, 15, 20, 30, 60].map((n) => <option key={n} value={n}>{n} minutes</option>)}
        </select>
      </div>
      <Field label="Minimum notice (hours)" name="minNoticeHours" type="number" min={0} max={168} step="0.5" defaultValue={initial.minNoticeMinutes / 60} error={errors.minNoticeHours} hint="Clients can't book, move or cancel online closer to the start than this." />
      <Field label="Book up to (days ahead)" name="maxDaysAhead" type="number" min={1} max={365} defaultValue={initial.maxDaysAhead} error={errors.maxDaysAhead} />
      <Field label="Upcoming bookings per client" name="maxActiveBookings" type="number" min={1} max={50} defaultValue={initial.maxActiveBookings} error={errors.maxActiveBookings} />
      {msg ? <Notice tone={msg.tone} live>{msg.text}</Notice> : null}
      <button type="submit" className="btn-primary" disabled={busy}>
        {busy ? <Spinner /> : null}
        Save rules
      </button>
    </form>
  );
}
