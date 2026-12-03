import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Slotwise is a self-initiated portfolio project by Alamgir Ahmed. Tidewater Physio and its clients are fictional; demo data resets daily.
        </p>
        <div className="flex gap-4">
          <Link href="/book" className="hover:text-ink">Book</Link>
          <a href="https://github.com/alamgir-ahmed/slotwise-booking-saas" className="hover:text-ink">Source on GitHub</a>
        </div>
      </div>
    </footer>
  );
}
