import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

function redirectTo(request: NextRequest, path: string, from: NextResponse) {
  const res = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

/**
 * Only refreshes/verifies the session and gates signed-out users.
 * Profile checks (inactive, must change password) happen in requireUser(),
 * which reuses the single get_session_context() call the layout already makes,
 * so there is no extra database query per request here.
 */
export async function middleware(request: NextRequest) {
  const { supabase, userId, getResponse } = await updateSession(request);
  const path = request.nextUrl.pathname;
  const isLogin = path === "/login";

  if (!userId) {
    return isLogin ? getResponse() : redirectTo(request, "/login", getResponse());
  }

  if (isLogin) {
    // requireUser() sends deactivated users here: end their session and show the message
    if (request.nextUrl.searchParams.get("error") === "inactive") {
      await supabase.auth.signOut();
      return getResponse();
    }
    return redirectTo(request, "/dashboard", getResponse());
  }
  if (path === "/") return redirectTo(request, "/dashboard", getResponse());
  return getResponse();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/health|api/cron|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|css|js|map)$).*)",
  ],
};
