import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

function redirectTo(request: NextRequest, path: string, from: NextResponse) {
  const res = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

export async function middleware(request: NextRequest) {
  const { supabase, user, getResponse } = await updateSession(request);
  const path = request.nextUrl.pathname;
  const isLogin = path === "/login";

  if (!user) {
    return isLogin ? getResponse() : redirectTo(request, "/login", getResponse());
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return redirectTo(request, "/login?error=inactive", getResponse());
  }
  if (profile.must_change_password && path !== "/change-password") {
    return redirectTo(request, "/change-password", getResponse());
  }
  if (isLogin || path === "/") return redirectTo(request, "/dashboard", getResponse());
  return getResponse();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health|api/cron).*)"],
};
