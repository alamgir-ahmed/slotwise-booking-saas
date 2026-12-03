"use client";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

type Item = { id: string; title: string; body: string; readAt: string | null; createdAt: string; kind: string };

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** In-app notifications. Polls every 30 s and when the tab regains focus. */
export function NotificationBell({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Item[] | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await api<{ unread: number; items: Item[] }>("/api/notifications");
    if (r.ok) {
      setUnread(r.data.unread);
      setItems(r.data.items);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 30_000);
    const onFocus = () => load();
    const onChange = () => load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("slotwise:changed", onChange);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("slotwise:changed", onChange);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markAll() {
    setUnread(0);
    setItems((xs) => xs?.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })) ?? null);
    await api("/api/notifications", { method: "PATCH", body: { all: true } });
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        className="btn-ghost relative min-h-10 px-2.5"
        aria-expanded={open}
        aria-controls="notif-panel"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
      >
        <Bell className="size-5" aria-hidden />
        <span className="sr-only">Notifications{unread ? `, ${unread} unread` : ""}</span>
        {unread > 0 ? (
          <span aria-hidden="true" className="absolute right-1 top-1 grid min-w-[1.15rem] place-items-center rounded-full bg-marigold px-1 text-[0.7rem] font-bold leading-[1.15rem] text-ink tabular">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id="notif-panel"
          className="panel absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden shadow-[0_18px_40px_-18px_rgb(24_32_46/0.4)]"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-base font-bold">Notifications</h2>
            {unread > 0 ? (
              <button type="button" onClick={markAll} className="text-sm font-semibold text-harbor hover:underline">
                Mark all as read
              </button>
            ) : null}
          </div>
          <ul className="max-h-[22rem] overflow-y-auto">
            {items === null ? (
              <li className="px-4 py-6 text-sm text-ink-3">Loading…</li>
            ) : items.length === 0 ? (
              <li className="px-4 py-6 text-sm text-ink-2">Nothing yet. Updates about your bookings will show up here.</li>
            ) : (
              items.slice(0, 8).map((n) => (
                <li key={n.id} className={`border-b border-line px-4 py-3 last:border-0 ${n.readAt ? "" : "bg-harbor-50/60"}`}>
                  <div className="flex items-start gap-2">
                    {!n.readAt ? <span className="mt-2 size-2 shrink-0 rounded-full bg-harbor" aria-label="Unread" /> : null}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{n.title}</p>
                      <p className="text-sm text-ink-2">{n.body}</p>
                      <p className="mt-0.5 text-xs text-ink-3">{timeAgo(n.createdAt)}</p>
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>
          <Link href={href} onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-harbor hover:bg-sunk">
            See all notifications
          </Link>
        </div>
      ) : null}
    </div>
  );
}
