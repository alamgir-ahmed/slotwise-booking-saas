"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

/** For appointments that have started: record the outcome. */
export function StatusActions({ id, status }: { id: string; status: "confirmed" | "completed" | "no_show" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function set(next: "confirmed" | "completed" | "no_show") {
    setBusy(true);
    setError(null);
    const r = await api(`/api/bookings/${id}`, { method: "PATCH", body: { action: "status", status: next } });
    setBusy(false);
    if (!r.ok) return setError(r.error.message);
    router.refresh();
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {status === "confirmed" ? (
          <>
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => set("completed")}>
              Mark completed
            </button>
            <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => set("no_show")}>
              Mark no-show
            </button>
          </>
        ) : (
          <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => set("confirmed")}>
            Undo ({status === "completed" ? "completed" : "no-show"})
          </button>
        )}
      </div>
      {error ? <p className="mt-1 text-sm text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
