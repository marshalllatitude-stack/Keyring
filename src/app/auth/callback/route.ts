import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Email confirmation links land here. Supabase has already confirmed the email
// before redirecting with a code; the code only signs the person in, and only in
// the browser they signed up in. If it can't, send them to sign in with their password.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  if (params.get("error")) {
    return NextResponse.redirect(new URL("/login?error=link", request.url));
  }
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.redirect(new URL("/login?confirmed=1", request.url));
  }
  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
