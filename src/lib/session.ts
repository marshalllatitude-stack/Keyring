import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

type Rights = Record<string, Record<string, string | boolean>>;
type Me = {
  id: string;
  org_id: string;
  display_name: string;
  organizations: { name: string; time_zone: string } | null;
  profiles: { name: string; is_admin: boolean; permissions: Rights; special: Record<string, boolean> } | null;
};

// Who is signed in, which company they're in and what their role allows.
// This only decides which buttons show. The database enforces the same rules on every read and write.
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data: me } = await supabase
    .from("memberships")
    .select("id, org_id, display_name, organizations(name, time_zone), profiles(name, is_admin, permissions, special)")
    .eq("user_id", claims.claims.sub)
    .eq("active", true)
    .order("created_at")
    .limit(1)
    .maybeSingle()
    .overrideTypes<Me, { merge: false }>();

  const role = me?.profiles;
  const can = (object: string, action: "read" | "create" | "edit" | "delete") => {
    const right = role?.permissions?.[object]?.[action];
    return Boolean(role?.is_admin || right === "all" || right === true);
  };
  const special = (key: string) => Boolean(role?.is_admin || role?.special?.[key]);
  return { supabase, me, can, special };
});

export async function requireCompany() {
  const session = await getSession();
  if (!session.me) redirect("/");
  return { ...session, me: session.me };
}
