import { pageAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await pageAdmin("/admin");
  return <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</div>;
}
