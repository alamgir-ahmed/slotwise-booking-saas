import { STATUS_LABEL } from "@/lib/format";
import type { AppointmentStatus } from "@/db/schema";

const tone: Record<AppointmentStatus, string> = {
  confirmed: "bg-harbor-50 text-harbor-600 border-harbor/25",
  completed: "bg-fern-50 text-fern border-fern/25",
  no_show: "bg-marigold-50 text-[#7a5410] border-marigold/40",
  cancelled: "bg-sunk text-ink-2 border-line-strong line-through decoration-1",
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone[status]}`}>{STATUS_LABEL[status]}</span>;
}
