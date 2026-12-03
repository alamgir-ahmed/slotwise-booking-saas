import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <p className="font-display text-7xl font-extrabold text-harbor tabular">404</p>
      <h1 className="mt-4 text-3xl font-bold">This page isn&apos;t on the calendar</h1>
      <p className="mt-3 text-ink-2">The link may be old or mistyped.</p>
      <div className="mt-6 flex justify-center gap-2">
        <Link href="/" className="btn-primary">Go to the home page</Link>
        <Link href="/book" className="btn-secondary">Book an appointment</Link>
      </div>
    </div>
  );
}
