"use server";
import type { Result } from "@/components/sheet";
import { explain, type DbError } from "@/lib/db-error";
import { requireCompany } from "@/lib/session";

// The database functions behind these check every right themselves.
const done = ({ error }: { error: DbError }): Result => (error ? { error: explain(error) } : {});

export async function postMessage(propertyId: string, body: string, mentions: string[], replyTo?: string): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("post_message", { p_property: propertyId, p_body: body, p_mentions: mentions, p_reply_to: replyTo }));
}

export async function editMessage(messageId: string, body: string, mentions: string[]): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("edit_message", { p_message: messageId, p_body: body, p_mentions: mentions }));
}

export async function deleteMessage(messageId: string): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("delete_message", { p_message: messageId }));
}

export async function deleteEvent(eventId: string): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("delete_event", { p_event: eventId }));
}

export async function pinMessage(messageId: string, pinned: boolean): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("pin_message", { p_message: messageId, p_pinned: pinned }));
}

export async function markChatRead(propertyId: string, through: string): Promise<Result> {
  const { supabase } = await requireCompany();
  return done(await supabase.rpc("mark_chat_read", { p_property: propertyId, p_through: through }));
}

// One notice, or all of them.
export async function markNoticesRead(noticeId?: string): Promise<Result> {
  const { supabase, me } = await requireCompany();
  return done(await supabase.rpc("mark_notices_read", { p_org: me.org_id, p_notice: noticeId }));
}
