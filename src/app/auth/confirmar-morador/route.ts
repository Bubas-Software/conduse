import { type NextRequest, NextResponse } from "next/server";
import { finishResidentSignup, residentConfirmationError } from "@/lib/resident-signup";
import { siteUrl } from "@/lib/site-url";
import { createResidentAuthClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.has("error") || searchParams.has("error_code") ? null : searchParams.get("code");
  let path = residentConfirmationError;
  if (code && code.length <= 512) {
    const { supabase, sessionState, applyCookies } = await createResidentAuthClient();
    path = await finishResidentSignup(code, {
      sessionState,
      exchangeCodeForSession: (value) => supabase.auth.exchangeCodeForSession(value),
      applyCookies,
    });
  }

  // No return URL from the request, nor token-bearing URLs in location/referrer.
  const response = NextResponse.redirect(new URL(path, siteUrl()));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
