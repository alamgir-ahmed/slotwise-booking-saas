import type { Metadata } from "next";
import { getDb } from "@/db";
import { listServices } from "@/lib/booking";
import { ServiceManager } from "@/components/admin/ServiceManager";

export const metadata: Metadata = { title: "Services", robots: { index: false } };

export default async function ServicesPage() {
  const services = await listServices(await getDb(), { includeInactive: true });
  return (
    <div>
      <h1 className="text-4xl font-bold">Services</h1>
      <p className="mt-2 max-w-2xl text-ink-2">What clients can book. Hiding a service keeps its past appointments; existing bookings stay in place.</p>
      <div className="mt-6">
        <ServiceManager services={services.map((s) => ({ id: s.id, name: s.name, description: s.description, durationMinutes: s.durationMinutes, bufferMinutes: s.bufferMinutes, priceCents: s.priceCents, color: s.color, isActive: s.isActive }))} />
      </div>
    </div>
  );
}
