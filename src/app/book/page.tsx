import type { Metadata } from "next";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings, listServices } from "@/lib/booking";
import { tzAbbrev } from "@/lib/time";
import { BookingFlow } from "@/components/booking/BookingFlow";

export const metadata: Metadata = { title: "Book an appointment", alternates: { canonical: "/book" } };
export const dynamic = "force-dynamic";

export default async function BookPage({ searchParams }: { searchParams: Promise<{ service?: string; start?: string }> }) {
  const sp = await searchParams;
  const db = await getDb();
  const [services, settings, user] = await Promise.all([listServices(db), getSettings(db), getCurrentUser()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="text-sm font-semibold text-harbor">{settings.name}</p>
      <h1 className="mt-1 text-4xl font-bold sm:text-5xl">Book an appointment</h1>
      <p className="mt-3 max-w-2xl text-ink-2">Pick a service and a time that suits you. You can reschedule or cancel online up to {Math.round(settings.minNoticeMinutes / 60)} hours before.</p>
      <div className="mt-8">
        <BookingFlow
          services={services.map((s) => ({ id: s.id, name: s.name, description: s.description, durationMinutes: s.durationMinutes, priceCents: s.priceCents, color: s.color }))}
          timezone={settings.timezone}
          tzLabel={tzAbbrev(new Date(), settings.timezone)}
          maxDaysAhead={settings.maxDaysAhead}
          minNoticeMinutes={settings.minNoticeMinutes}
          signedIn={!!user}
          role={user?.role ?? null}
          initialServiceId={sp.service}
          initialStart={sp.start && !Number.isNaN(Date.parse(sp.start)) ? sp.start : undefined}
        />
      </div>
    </div>
  );
}
