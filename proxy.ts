import { NextResponse, type NextRequest } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { REQUEST_ID_HEADER, requestIdFrom } from "@/lib/logger";

/** Reachable without a session. */
const PUBLIC_PATHS = new Set(["/login", "/api/auth/login", "/api/health"]);

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function json(status: number, code: string, message: string, requestId: string) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { [REQUEST_ID_HEADER]: requestId } });
}

/** Browsers always send Origin on cross-site POSTs; reject ones from another site (CSRF). */
function isCrossOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false; // non-browser clients (curl, server-to-server)
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export async function proxy(request: NextRequest) {
  const requestId = requestIdFrom(request.headers);
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && UNSAFE_METHODS.has(request.method) && isCrossOrigin(request)) {
    return json(403, "CROSS_ORIGIN_BLOCKED", "Cross-origin requests are not allowed.", requestId);
  }

  const config = getAuthConfig();

  if (!PUBLIC_PATHS.has(pathname)) {
    if (config.mode === "misconfigured") {
      // Fail closed: never serve data when auth isn't set up correctly.
      console.error(JSON.stringify({ level: "error", msg: "auth misconfigured", reason: config.reason, requestId }));
      return isApi
        ? json(503, "AUTH_NOT_CONFIGURED", "The app is not configured yet.", requestId)
        : new NextResponse("The app is not configured yet. Set APP_PASSWORD and SESSION_SECRET.", { status: 503 });
    }
    if (config.mode === "enabled") {
      const ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, config.secret);
      if (!ok) {
        if (isApi) return json(401, "UNAUTHENTICATED", "Sign in to continue.", requestId);
        const login = new URL("/login", request.url);
        login.searchParams.set("next", pathname + request.nextUrl.search);
        return NextResponse.redirect(login);
      }
    }
  }

  const headers = new Headers(request.headers);
  headers.set(REQUEST_ID_HEADER, requestId);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(REQUEST_ID_HEADER, requestId);
  return response;
}

export const config = {
  // Everything except static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
