export const formatPrice = (cents: number) =>
  cents === 0 ? "Free" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export const formatDuration = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export const STATUS_LABEL = { confirmed: "Confirmed", completed: "Completed", no_show: "No-show", cancelled: "Cancelled" } as const;

/** Tailwind classes for a service colour swatch (kept literal so Tailwind can see them). */
export const SERVICE_COLOR: Record<string, { dot: string; soft: string; bar: string }> = {
  harbor: { dot: "bg-harbor", soft: "bg-harbor-50", bar: "border-harbor" },
  marigold: { dot: "bg-marigold", soft: "bg-marigold-50", bar: "border-marigold" },
  fern: { dot: "bg-fern", soft: "bg-fern-50", bar: "border-fern" },
  plum: { dot: "bg-plum", soft: "bg-plum-50", bar: "border-plum" },
  coral: { dot: "bg-coral", soft: "bg-coral-50", bar: "border-coral" },
};
export const serviceColor = (c: string) => SERVICE_COLOR[c] ?? SERVICE_COLOR.harbor;
