import { loadHeader } from "@/lib/chat-data";

export async function GET() {
  return Response.json(await loadHeader(), { headers: { "Cache-Control": "private, no-store" } });
}
