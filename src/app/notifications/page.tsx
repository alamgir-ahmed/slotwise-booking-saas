import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { pageUser } from "@/lib/auth";
import { NotificationsPage } from "@/components/NotificationsPage";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await pageUser("/notifications");
  if (user.role === "admin") redirect("/admin/notifications");
  return <NotificationsPage user={user} />;
}
