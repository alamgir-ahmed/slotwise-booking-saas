"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function MarkAllRead() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary btn-sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/notifications", { method: "PATCH", body: { all: true } });
        window.dispatchEvent(new Event("slotwise:changed"));
        router.refresh();
        setBusy(false);
      }}
    >
      Mark all as read
    </button>
  );
}
