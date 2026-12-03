import { getCurrentUser } from "@/lib/auth";
import { ok, route } from "@/lib/http";

export const GET = route(async () => ok({ user: await getCurrentUser() }));
