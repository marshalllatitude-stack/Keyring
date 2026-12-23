import type { NextRequest } from "next/server";
import type { Show } from "@/lib/chat";
import { isId, loadChat } from "@/lib/chat-data";

// The open chat asks this every few seconds for anything new.
export async function GET(request: NextRequest, { params }: RouteContext<"/properties/[id]/chat">) {
  const { id } = await params;
  const query = request.nextUrl.searchParams;
  const show = query.get("show") ?? "all";
  const include = query.get("include");
  if (!isId(id) || !["all", "messages", "events"].includes(show)) return Response.json(null, { status: 404 });
  const chat = await loadChat(id, { show: show as Show, limit: Number(query.get("limit")) || 50, include: isId(include) ? include : undefined });
  return Response.json(chat, { status: chat ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
}
