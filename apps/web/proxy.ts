import { NextResponse, type NextRequest } from "next/server";

/** Forwards the requested path and query to server components as `x-pathname`, for the /admin sign-in `returnTo`. */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/admin/:path*",
};
