import { getDb } from "@/db";
import { getSettings, listServices } from "@/lib/booking";
import { ok, route } from "@/lib/http";

export const GET = route(async () => {
  const db = await getDb();
  const [services, settings] = await Promise.all([listServices(db), getSettings(db)]);
  return ok({
    business: { name: settings.name, timezone: settings.timezone, maxDaysAhead: settings.maxDaysAhead, minNoticeMinutes: settings.minNoticeMinutes },
    services: services.map((s) => ({
      id: s.id, name: s.name, description: s.description, durationMinutes: s.durationMinutes, priceCents: s.priceCents, color: s.color,
    })),
  });
});
