import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";

const styles = {
  error: { box: "bg-danger-50 border-danger/30 text-ink", icon: <CircleAlert className="size-5 text-danger shrink-0" aria-hidden /> },
  success: { box: "bg-fern-50 border-fern/30 text-ink", icon: <CircleCheck className="size-5 text-fern shrink-0" aria-hidden /> },
  info: { box: "bg-harbor-50 border-harbor/25 text-ink", icon: <Info className="size-5 text-harbor shrink-0" aria-hidden /> },
};

export function Notice({ tone = "info", children, live = false }: { tone?: keyof typeof styles; children: ReactNode; live?: boolean }) {
  const s = styles[tone];
  return (
    <div role={live ? (tone === "error" ? "alert" : "status") : undefined} className={`flex gap-2.5 rounded-control border px-3.5 py-3 text-sm ${s.box}`}>
      {s.icon}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
