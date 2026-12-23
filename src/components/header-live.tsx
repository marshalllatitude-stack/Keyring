"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { markNoticesRead } from "@/app/properties/chat-actions";
import type { HeaderData } from "@/lib/chat";
import { clock, dayIn, dayName } from "@/lib/format";
import { getJson, HEADER_CHANGED, usePoll } from "./poll";

// The bell and the main tabs. Both change while a page is open, so they check for news every 30 seconds.
export function HeaderLive({ initial, active, zone }: { initial: HeaderData | null; active: "home" | "properties"; zone: string }) {
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  async function load() {
    const next = await getJson<HeaderData>("/bell");
    if (next) setData(next);
  }
  usePoll(() => { if (data) void load(); }, 30_000);

  useEffect(() => {
    const onChange = () => { void load(); };
    window.addEventListener(HEADER_CHANGED, onChange);
    return () => window.removeEventListener(HEADER_CHANGED, onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  async function read(id?: string) {
    setData((d) => d && { ...d, notices: d.notices.map((n) => (!id || n.id === id ? { ...n, unread: false } : n)) });
    await markNoticesRead(id).catch(() => undefined);
    void load();
  }

  const notices = data?.notices ?? [];
  const fresh = notices.filter((n) => n.unread).length;
  const chats = data?.unread.length ?? 0;
  const tab = (on: boolean) =>
    `inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${on ? "bg-white/15 text-white" : "text-white/80 hover:text-white"}`;

  return (
    <>
      {data && (
        <div ref={box} className="relative sm:order-last">
          <button ref={button} type="button" aria-expanded={open} aria-controls="bell-panel"
            aria-label={fresh ? `Notifications, ${fresh} new` : "Notifications"}
            className="relative grid h-11 w-11 place-items-center rounded-lg text-white/90 hover:bg-white/10"
            onClick={() => { if (!open) void load(); setOpen(!open); }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20.5a2.2 2.2 0 0 0 4 0" />
            </svg>
            {fresh > 0 && <span className="absolute top-1 right-0.5 min-w-5 rounded-full bg-gold px-1 text-center text-xs leading-5 font-bold text-[#2a1f05]">{fresh > 9 ? "9+" : fresh}</span>}
          </button>
          {open && (
            <div id="bell-panel" role="region" aria-label="Notifications"
              className="fixed inset-x-3 top-16 z-30 max-h-[70dvh] overflow-y-auto rounded-2xl border border-line bg-white p-2 text-ink shadow-xl sm:absolute sm:inset-x-auto sm:top-12 sm:right-0 sm:w-96">
              <div className="flex min-h-11 items-center justify-between px-2">
                <h2 className="font-extrabold">Notifications</h2>
                {fresh > 0 && <button type="button" className="btn-quiet" onClick={() => void read()}>Mark all read</button>}
              </div>
              {notices.length === 0 && <p className="px-2 pb-3 text-sm text-muted">When someone tags you with @ in a property chat, it shows up here.</p>}
              <ul>
                {notices.map((n) => (
                  <li key={n.id}>
                    <Link href={`/properties/${n.property_id}?message=${n.message_id}`} onClick={() => { setOpen(false); void read(n.id); }}
                      className={`block rounded-xl px-3 py-2.5 text-sm hover:bg-ground ${n.unread ? "bg-spruce/10" : ""}`}>
                      <span className={n.unread ? "font-bold" : "font-medium"}>
                        {n.author ?? "Someone who left"} mentioned you on {n.property_name}
                        {n.unread && <span className="sr-only"> (new)</span>}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block break-words text-muted">{n.body}</span>
                      <span className="mt-0.5 block text-xs text-muted">{dayName(dayIn(n.created_at, zone), data.today)}, {clock(n.created_at, zone)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <nav aria-label="Main" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
        <Link href="/" className={tab(active === "home")} aria-current={active === "home" ? "page" : undefined}>Home</Link>
        <Link href="/properties" className={tab(active === "properties")} aria-current={active === "properties" ? "page" : undefined}>
          Properties
          {chats > 0 && <span className="h-2 w-2 rounded-full bg-gold"><span className="sr-only">Unread chats</span></span>}
        </Link>
      </nav>
    </>
  );
}
