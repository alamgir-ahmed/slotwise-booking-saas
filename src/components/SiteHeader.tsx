import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "./ui/Logo";
import { NotificationBell } from "./NotificationBell";
import { SignOutButton } from "./SignOutButton";
import { MobileNav } from "./MobileNav";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const links = !user
    ? [{ href: "/book", label: "Book" }]
    : user.role === "admin"
      ? [
          { href: "/admin", label: "Overview" },
          { href: "/admin/calendar", label: "Calendar" },
          { href: "/admin/appointments", label: "Appointments" },
          { href: "/admin/services", label: "Services" },
          { href: "/admin/availability", label: "Availability" },
        ]
      : [
          { href: "/book", label: "Book" },
          { href: "/dashboard", label: "My appointments" },
        ];

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href={user ? (user.role === "admin" ? "/admin" : "/dashboard") : "/"} aria-label="Slotwise home" className="mr-2 shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-control px-3 py-2 text-[0.95rem] font-medium text-ink-2 hover:bg-sunk hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          {user ? (
            <>
              <NotificationBell href={user.role === "admin" ? "/admin/notifications" : "/notifications"} />
              <span className="hidden max-w-40 truncate px-2 text-sm text-ink-2 lg:inline" title={user.email}>
                {user.name}
                {user.role === "admin" ? <span className="ml-1.5 rounded-full bg-harbor-50 px-2 py-0.5 text-xs font-semibold text-harbor-600">Admin</span> : null}
              </span>
              <div className="hidden md:block">
                <SignOutButton />
              </div>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost btn-sm hidden sm:inline-flex">
                Sign in
              </Link>
              <Link href="/register" className="btn-primary btn-sm">
                Create account
              </Link>
            </>
          )}
          <MobileNav links={links} signedIn={!!user} />
        </div>
      </div>
    </header>
  );
}
