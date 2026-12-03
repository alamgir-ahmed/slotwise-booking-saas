"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { Spinner } from "../ui/Spinner";

export function DemoButtons({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState<"customer" | "admin" | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function go(role: "customer" | "admin") {
    setBusy(role);
    setError(null);
    const r = await api("/api/auth/demo", { method: "POST", body: { role } });
    if (r.ok) {
      window.location.href = role === "admin" ? "/admin" : "/dashboard";
      return;
    }
    setBusy(null);
    setError(r.error.message);
  }
  return (
    <div>
      <div className={`flex ${compact ? "flex-col sm:flex-row" : "flex-col"} gap-2`}>
        <button type="button" className="btn-secondary flex-1" disabled={!!busy} onClick={() => go("customer")}>
          {busy === "customer" ? <Spinner /> : null}
          Try as a client (Jordan)
        </button>
        <button type="button" className="btn-secondary flex-1" disabled={!!busy} onClick={() => go("admin")}>
          {busy === "admin" ? <Spinner /> : null}
          Try as the studio admin (Maya)
        </button>
      </div>
      {error ? <p className="mt-2 text-sm text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
