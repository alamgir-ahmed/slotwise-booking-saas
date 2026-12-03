import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

/**
 * Wraps a route handler:
 *  - blocks cross-site writes (Origin must match Host for non-GET requests)
 *  - turns AppError / validation errors into consistent JSON: { error: { code, message, fields? } }
 */
export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) {
        throw new AppError(403, "bad_origin", "Cross-site request blocked.");
      }
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof AppError) {
        return NextResponse.json({ error: { code: err.code, message: err.message, ...err.details } }, { status: err.status });
      }
      if (err instanceof ZodError) {
        const fields: Record<string, string> = {};
        for (const issue of err.issues) {
          const key = issue.path.join(".") || "_";
          if (!fields[key]) fields[key] = issue.message;
        }
        return NextResponse.json(
          { error: { code: "validation_error", message: "Check the highlighted fields.", fields } },
          { status: 422 },
        );
      }
      console.error(err);
      return NextResponse.json({ error: { code: "server_error", message: "Something went wrong on our side. Try again." } }, { status: 500 });
    }
  };
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError(400, "bad_json", "The request body must be JSON.");
  }
  return schema.parse(body);
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
