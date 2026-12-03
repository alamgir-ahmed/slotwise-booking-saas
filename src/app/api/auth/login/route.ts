import { getDb } from "@/db";
import { checkCredentials, createSession } from "@/lib/auth";
import { ok, readJson, route } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const { email, password } = await readJson(req, loginSchema);
  const db = await getDb();
  const user = await checkCredentials(db, email, password);
  await createSession(db, user.id);
  return ok({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
