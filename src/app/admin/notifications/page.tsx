import type { Metadata } from "next";
import { pageAdmin } from "@/lib/auth";
import { NotificationsPage } from "@/components/NotificationsPage";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default async function Page() {
  const user = await pageAdmin("/admin/notifications");
  return <div className="-mx-4 -my-8 sm:-mx-6 sm:-my-10"><NotificationsPage user={user} /></div>;
}
