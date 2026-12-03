"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { SignOutButton } from "./SignOutButton";

export function MobileNav({ links, signedIn }: { links: { href: string; label: string }[]; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button type="button" className="btn-ghost min-h-10 px-2.5" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
        {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
      </button>
      {open ? (
        <nav id="mobile-nav" aria-label="Mobile" className="absolute inset-x-0 top-16 z-30 border-b border-line bg-surface px-4 pb-4 pt-2 shadow-[0_18px_30px_-20px_rgb(24_32_46/0.35)]">
          <ul className="flex flex-col">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={`block rounded-control px-3 py-3 font-medium ${pathname === l.href ? "bg-harbor-50 text-harbor-600" : "text-ink hover:bg-sunk"}`}>
                  {l.label}
                </Link>
              </li>
            ))}
            {signedIn ? (
              <li className="mt-2 border-t border-line pt-2">
                <SignOutButton className="btn-ghost w-full justify-start" />
              </li>
            ) : (
              <li>
                <Link href="/login" className="block rounded-control px-3 py-3 font-medium text-ink hover:bg-sunk">
                  Sign in
                </Link>
              </li>
            )}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
