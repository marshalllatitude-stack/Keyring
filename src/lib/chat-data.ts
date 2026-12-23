import "server-only";
import { cache } from "react";
import { todayIn } from "@/lib/format";
import { requireCompany, getSession } from "@/lib/session";
import type { ChatData, HeaderData, Show } from "@/lib/chat";

export const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export async function loadChat(propertyId: string, options: { show?: Show; limit?: number; include?: string } = {}): Promise<ChatData | null> {
  const { supabase, me } = await requireCompany();
  const { data, error } = await supabase.rpc("property_chat", {
    p_property: propertyId, p_show: options.show ?? "all", p_limit: options.limit ?? 50, p_include: options.include,
  });
  if (error) throw new Error(error.message);
  return data ? { ...(data as unknown as Omit<ChatData, "today">), today: todayIn(me.organizations?.time_zone ?? "America/Denver") } : null;
}

// The bell and the unread counts, for the header on every page. Null until the person has a company.
export const loadHeader = cache(async (): Promise<HeaderData | null> => {
  const { supabase, me } = await getSession();
  if (!me) return null;
  const [notices, unread] = await Promise.all([
    supabase.rpc("my_notices", { p_org: me.org_id }),
    supabase.rpc("chat_unread", { p_org: me.org_id }),
  ]);
  const failed = notices.error ?? unread.error;
  if (failed) throw new Error(failed.message);
  return { notices: notices.data!, unread: unread.data!, today: todayIn(me.organizations?.time_zone ?? "America/Denver") };
});
