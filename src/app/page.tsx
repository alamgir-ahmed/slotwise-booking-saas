import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { getSettings, listServices } from "@/lib/booking";
import { getCurrentUser } from "@/lib/auth";
import { LiveSlots } from "@/components/booking/LiveSlots";
import { DemoButtons } from "@/components/auth/DemoButtons";

export const metadata: Metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";

const client = [
  ["Book in three steps", "Choose a service, pick an open time, confirm. Taken times are shown struck through, so nobody guesses."],
  ["Change plans without calling", "Reschedule to any open time or cancel online, up to the studio's notice cut-off."],
  ["Know what changed", "In-app notifications when a booking is confirmed, moved or cancelled, by you or by the studio."],
];
const studio = [
  ["A calendar that matches reality", "Week view with opening hours, breaks and time off. Open any appointment to move, cancel or mark it."],
  ["Services, hours and rules", "Set lengths, cleanup buffers and prices; lunch breaks; how far ahead and how late clients can book."],
  ["One list for everything", "Search and filter upcoming and past appointments, and record completed visits and no-shows."],
];

export default async function Home() {
  const db = await getDb();
  const [services, settings, user] = await Promise.all([listServices(db), getSettings(db), getCurrentUser()]);
  const demo = process.env.DEMO_MODE === "true";

  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-start">
          {/* Top-aligned so the headline doesn't move while live availability loads (no layout shift). */}
          <div className="lg:pt-16">
            <h1 className="text-5xl font-extrabold leading-[1.02] sm:text-6xl">Appointment booking that never double-books.</h1>
            <p className="mt-5 max-w-xl text-lg text-ink-2">
              Slotwise lets clients book, move and cancel appointments themselves, while the studio runs services, hours and the calendar from one place. Try the live demo for Tidewater Physio, a fictional clinic.
            </p>
            {demo && !user ? (
              <div className="mt-8 max-w-md">
                <p className="mb-2 text-sm font-semibold text-ink-2">Explore without signing up:</p>
                <DemoButtons />
              </div>
            ) : (
              <div className="mt-8 flex flex-wrap gap-2">
                <Link href={user?.role === "admin" ? "/admin" : "/dashboard"} className="btn-primary">
                  Go to {user?.role === "admin" ? "the studio dashboard" : "my appointments"}
                </Link>
                <Link href="/book" className="btn-secondary">Book an appointment</Link>
              </div>
            )}
          </div>
          <LiveSlots services={services.map((s) => ({ id: s.id, name: s.name, durationMinutes: s.durationMinutes }))} timezone={settings.timezone} maxDaysAhead={settings.maxDaysAhead} businessName={settings.name} />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="two-sides">
        <h2 id="two-sides" className="max-w-2xl text-3xl font-bold sm:text-4xl">Two sides of the same calendar</h2>
        <div className="mt-8 grid gap-10 md:grid-cols-2">
          {[{ title: "For clients", items: client }, { title: "For the studio", items: studio }].map((col) => (
            <div key={col.title}>
              <h3 className="border-b-2 border-ink pb-2 text-xl font-bold">{col.title}</h3>
              <dl className="mt-4 space-y-5">
                {col.items.map(([t, d]) => (
                  <div key={t}>
                    <dt className="font-semibold">{t}</dt>
                    <dd className="mt-1 text-ink-2">{d}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-ink text-white" aria-labelledby="race">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 id="race" className="text-3xl font-bold text-white sm:text-4xl">Two people, one time, one winner</h2>
            <p className="mt-4 text-white/80">
              When two clients press &ldquo;Book&rdquo; for the same time at the same moment, checking availability in code isn&apos;t enough. Slotwise also asks Postgres to refuse any two active appointments whose time ranges overlap, including the cleanup buffer. The second request gets a clear &ldquo;just taken&rdquo; message and fresh times.
            </p>
            <p className="mt-4 text-white/80">The test suite fires 12 simultaneous requests at one slot and checks that exactly one succeeds.</p>
          </div>
          <pre className="overflow-x-auto rounded-panel border border-white/15 bg-white/5 p-5 text-sm leading-relaxed text-white/90" aria-label="SQL constraint excerpt"><code>{`ALTER TABLE appointments ADD
  CONSTRAINT appointments_no_overlap
  EXCLUDE USING gist (
    tstzrange(starts_at, blocked_until, '[)')
      WITH &&
  )
  WHERE (status <> 'cancelled');`}</code></pre>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="stack">
        <h2 id="stack" className="text-3xl font-bold">How it&apos;s built</h2>
        <p className="mt-3 max-w-3xl text-ink-2">
          Next.js App Router with TypeScript and Tailwind CSS; REST-style route handlers with Zod validation; Postgres on Neon through Drizzle ORM; password hashing with scrypt and database-backed, http-only sessions; role-based access for clients and studio admins. Everything you can click here is wired to the real database.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/book" className="btn-primary">Book a demo appointment</Link>
          <a href="https://github.com/alamgir-ahmed/slotwise-booking-saas" className="btn-secondary">Read the source</a>
        </div>
      </section>
    </>
  );
}
