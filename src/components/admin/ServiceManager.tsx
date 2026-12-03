"use client";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/client";
import { formatDuration, formatPrice, serviceColor } from "@/lib/format";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";
import { Spinner } from "../ui/Spinner";

type Svc = { id: string; name: string; description: string; durationMinutes: number; bufferMinutes: number; priceCents: number; color: string; isActive: boolean };
const COLORS = ["harbor", "fern", "marigold", "coral", "plum"] as const;

export function ServiceManager({ services }: { services: Svc[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Svc | "new" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name") ?? ""),
      description: String(f.get("description") ?? ""),
      durationMinutes: Number(f.get("durationMinutes")),
      bufferMinutes: Number(f.get("bufferMinutes")),
      priceCents: Math.round(Number(f.get("price")) * 100),
      color: String(f.get("color") ?? "harbor"),
      isActive: f.get("isActive") === "on",
    };
    setBusy(true);
    setErrors({});
    setFormError(null);
    const r = editing === "new" ? await api("/api/admin/services", { method: "POST", body }) : await api(`/api/admin/services/${(editing as Svc).id}`, { method: "PATCH", body });
    setBusy(false);
    if (!r.ok) {
      const fields = { ...(r.error.fields ?? {}) };
      if (fields.priceCents) fields.price = fields.priceCents;
      setErrors(fields);
      if (!r.error.fields) setFormError(r.error.message);
      return;
    }
    setFlash(editing === "new" ? `Added “${body.name}”.` : `Saved “${body.name}”.`);
    setEditing(null);
    router.refresh();
  }

  async function toggle(s: Svc) {
    const r = await api(`/api/admin/services/${s.id}`, { method: "PATCH", body: { isActive: !s.isActive } });
    if (r.ok) {
      setFlash(s.isActive ? `“${s.name}” is hidden from booking.` : `“${s.name}” is open for booking.`);
      router.refresh();
    } else setFlash(r.error.message);
  }

  const current = editing && editing !== "new" ? editing : null;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">{services.filter((s) => s.isActive).length} of {services.length} services open for booking.</p>
        <button type="button" className="btn-primary" onClick={() => { setErrors({}); setFormError(null); setEditing("new"); }}>
          <Plus className="size-4" aria-hidden /> Add service
        </button>
      </div>
      {flash ? <p className="mt-3 text-sm font-medium text-fern" role="status">{flash}</p> : null}

      {services.length === 0 ? (
        <p className="mt-6 rounded-panel border border-dashed border-line-strong p-8 text-center text-ink-2">No services yet. Add your first one so clients can book.</p>
      ) : (
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {services.map((s) => (
            <li key={s.id} className={`panel p-4 ${s.isActive ? "" : "bg-sunk/60"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className={`size-3 rounded-full ${serviceColor(s.color).dot}`} aria-hidden />
                  <h2 className="text-lg font-bold">{s.name}</h2>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.isActive ? "bg-fern-50 text-fern" : "bg-sunk text-ink-2"}`}>{s.isActive ? "Bookable" : "Hidden"}</span>
              </div>
              <p className="mt-1 text-sm text-ink-2">{s.description || "No description."}</p>
              <p className="mt-2 text-sm tabular">
                {formatDuration(s.durationMinutes)} + {s.bufferMinutes} min buffer, {formatPrice(s.priceCents)}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setErrors({}); setFormError(null); setEditing(s); }}>Edit</button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => toggle(s)}>{s.isActive ? "Hide from booking" : "Open for booking"}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add a service" : `Edit ${current?.name ?? ""}`}>
        <form onSubmit={save} noValidate className="space-y-4" key={current?.id ?? "new"}>
          {formError ? <Notice tone="error" live>{formError}</Notice> : null}
          <Field label="Name" name="name" defaultValue={current?.name} required maxLength={60} error={errors.name} />
          <div>
            <label htmlFor="f-description" className="label">Description</label>
            <textarea id="f-description" name="description" className="input min-h-20 py-2" maxLength={240} defaultValue={current?.description} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Length (minutes)" name="durationMinutes" type="number" min={10} max={480} step={5} defaultValue={current?.durationMinutes ?? 45} error={errors.durationMinutes} />
            <Field label="Buffer after (min)" name="bufferMinutes" type="number" min={0} max={120} step={5} defaultValue={current?.bufferMinutes ?? 10} error={errors.bufferMinutes} hint="Cleanup time kept free." />
          </div>
          <Field label="Price (USD)" name="price" type="number" min={0} step="0.01" defaultValue={current ? (current.priceCents / 100).toFixed(2) : "60.00"} error={errors.price} />
          <fieldset>
            <legend className="label">Calendar colour</legend>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <label key={c} className="cursor-pointer">
                  <input type="radio" name="color" value={c} defaultChecked={(current?.color ?? "harbor") === c} className="peer sr-only" />
                  <span className={`block size-8 rounded-full ${serviceColor(c).dot} ring-offset-2 peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-marigold`} />
                  <span className="sr-only">{c}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="isActive" defaultChecked={current?.isActive ?? true} className="size-4 accent-harbor" />
            <span>Open for booking</span>
          </label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? <Spinner /> : null}
              {editing === "new" ? "Add service" : "Save changes"}
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
