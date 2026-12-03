import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/booking";
import { formatDateTime } from "@/lib/time";
import { MarkAllRead } from "./MarkAllRead";

export async function NotificationsPage({ user }: { user: SessionUser }) {
  const db = await getDb();
  const [items, settings] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(100),
    getSettings(db),
  ]);
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-4xl font-bold">Notifications</h1>
        {unread ? <MarkAllRead /> : null}
      </div>
      <p className="mt-2 text-ink-2">{unread ? `${unread} unread.` : "You're all caught up."}</p>
      {items.length === 0 ? (
        <p className="mt-8 text-ink-2">Nothing yet. Updates about bookings will appear here.</p>
      ) : (
        <ul className="panel mt-6 divide-y divide-line">
          {items.map((n) => (
            <li key={n.id} className={`flex gap-3 px-4 py-4 sm:px-5 ${n.readAt ? "" : "bg-harbor-50/60"}`}>
              <span className={`mt-2 size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-harbor"}`} aria-hidden />
              <div>
                <p className="font-semibold">
                  {n.title}
                  {!n.readAt ? <span className="sr-only"> (unread)</span> : null}
                </p>
                <p className="text-ink-2">{n.body}</p>
                <p className="mt-0.5 text-sm text-ink-3">{formatDateTime(n.createdAt, settings.timezone)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
