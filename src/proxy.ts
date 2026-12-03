import { NextResponse, type NextRequest } from "next/server";

// Fast redirect for signed-out visitors to private pages. Real session checks happen on the server
// in each page and API route; this only looks for the cookie so the browser gets a proper 307.
export function proxy(req: NextRequest) {
  if (!req.cookies.has("sw_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/admin/:path*", "/notifications/:path*"] };
