"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createCompany(form: FormData) {
  const name = String(form.get("company") ?? "").trim();
  const displayName = String(form.get("display_name") ?? "").trim();
  if (!name || !displayName) redirect("/?error=missing");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_organization", {
    p_name: name,
    p_display_name: displayName,
  });
  if (error) redirect("/?error=create");
  redirect("/");
}
