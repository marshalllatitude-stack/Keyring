"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { deleteEvent, deleteMessage, editMessage, markChatRead, pinMessage, postMessage } from "@/app/properties/chat-actions";
import { splitNames, type ChatData, type ChatEvent, type Message, type Person, type Show } from "@/lib/chat";
import { clock, count, dayIn, dayName } from "@/lib/format";
import { Composer } from "./composer";
import { getJson, HEADER_CHANGED, usePoll } from "./poll";
import { RemoveButton, type Result } from "./sheet";

type Props = {
  propertyId: string; propertyName: string; initial: ChatData; people: Person[]; meId: string; zone: string;
  target?: string; // a message the person followed a notice to
  canPin: boolean; canDelete: boolean;
};
type Scroll = { to: "end" } | { to: "keep"; fromEnd: number } | { to: "message"; id: string } | null;

const filters: [Show, string][] = [["all", "All"], ["messages", "Messages"], ["events", "Events"]];
const PAGE = 50;

export function Chat({ propertyId, propertyName, initial, people, meId, zone, target, canPin, canDelete }: Props) {
  const [data, setData] = useState(initial);
  const [show, setShow] = useState<Show>("all");
  const [limit, setLimit] = useState(PAGE);
  const [include, setInclude] = useState(target);
  const [offline, setOffline] = useState(false);
  const [below, setBelow] = useState(false); // something new arrived while reading further up
  const [openThreads, setOpenThreads] = useState<string[]>(() => threadOf(initial, target));
  const [newReplies, setNewReplies] = useState(initial.new_replies);
  const feed = useRef<HTMLDivElement>(null);
  const scroll = useRef<Scroll>(target ? { to: "message", id: target } : { to: "end" });
  const request = useRef(0);

  async function load(next: { show?: Show; limit?: number; include?: string; scroll?: Scroll } = {}) {
    const ticket = ++request.current;
    const query = new URLSearchParams({ show: next.show ?? show, limit: String(next.limit ?? limit) });
    const linked = next.include ?? include;
    if (linked) query.set("include", linked);
    const fresh = await getJson<ChatData>(`/properties/${propertyId}/chat?${query}`);
    if (ticket !== request.current) return; // a newer request is on its way
    setOffline(!fresh);
    if (!fresh) return;
    const el = feed.current;
    const atEnd = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    scroll.current = next.scroll ?? (atEnd ? { to: "end" } : null);
    if (!next.scroll && !atEnd && fresh.latest !== data.latest) setBelow(true);
    if (next.scroll?.to === "message") setOpenThreads((open) => [...open, ...threadOf(fresh, (next.scroll as { id: string }).id)]);
    setNewReplies((old) => [...old.filter((o) => !fresh.new_replies.some((n) => n.id === o.id)), ...fresh.new_replies]);
    setData(fresh);
  }

  usePoll(() => void load(), 7_000);

  // The page around the chat re-rendered: a part was replaced, a lock changed, or another notice was tapped.
  const onPageChange = useEffectEvent((message: string | undefined, first: boolean) => {
    if (first) return;
    if (message && message !== include) {
      setInclude(message);
      setShow("all");
      void load({ show: "all", include: message, scroll: { to: "message", id: message } });
    } else void load();
  });
  const mounted = useRef(false);
  useEffect(() => { onPageChange(target, !mounted.current); mounted.current = true; }, [initial, target]);

  useLayoutEffect(() => {
    const el = feed.current, want = scroll.current;
    scroll.current = null;
    if (!el || !want) return;
    if (want.to === "end") el.scrollTop = el.scrollHeight;
    if (want.to === "keep") el.scrollTop = el.scrollHeight - want.fromEnd;
    if (want.to === "message") {
      const row = document.getElementById(`message-${want.id}`);
      if (row) el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - 60;
      else el.scrollTop = el.scrollHeight;
    }
  }, [data]);

  // Reading it is what marks it read: the chat has to be on screen, not behind the Details tab or another window.
  const markRead = useEffectEvent(async () => {
    if (!data.unread || !data.latest || show === "events") return;
    if (document.visibilityState !== "visible" || !feed.current?.offsetParent) return;
    const result = await markChatRead(propertyId, data.latest).catch(() => ({ error: "offline" }));
    if (!result?.error) window.dispatchEvent(new Event(HEADER_CHANGED));
  });
  useEffect(() => { void markRead(); }, [data, show]);

  async function act(run: Promise<Result>, then?: { show?: Show; scroll?: Scroll }): Promise<Result> {
    const result = await run;
    if (!result?.error) await load(then);
    return result;
  }

  function toggleThread(id: string) {
    setOpenThreads((open) => (open.includes(id) ? open.filter((x) => x !== id) : [...open, id]));
    setNewReplies((list) => list.filter((r) => r.id !== id));
  }

  function goTo(id: string) {
    setInclude(id);
    setNewReplies((list) => list.filter((r) => r.id !== id));
    setShow("all");
    void load({ show: "all", include: id, scroll: { to: "message", id } });
  }

  const waiting = newReplies.filter((r) => !openThreads.includes(r.id));
  const days = data.items.map((item) => dayIn(item.created_at, zone));
  const shared = { people, meId, zone, canPin, canDelete, act, propertyId, linked: include };

  return (
    <section aria-label="Property chat" className="flex h-[calc(100dvh-16.5rem)] min-h-96 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm lg:h-[42rem]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-line px-4 py-2">
        <h2 className="text-lg font-extrabold max-lg:sr-only">Property chat</h2>
        <div role="group" aria-label="Show" className="flex gap-1">
          {filters.map(([key, name]) => (
            <button key={key} type="button" aria-pressed={show === key}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold ${show === key ? "bg-spruce text-white" : "text-spruce hover:bg-spruce/10"}`}
              onClick={() => { setShow(key); void load({ show: key, scroll: { to: "end" } }); }}>
              {name}
            </button>
          ))}
        </div>
      </div>

      {data.pins.length > 0 && (
        <ul aria-label="Pinned" className="max-h-32 shrink-0 divide-y divide-[#f2d58a] overflow-y-auto border-b border-[#f2d58a] bg-warn-soft">
          {data.pins.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => goTo(p.id)} className="flex min-h-11 w-full items-center gap-2 px-4 py-1.5 text-left text-sm text-[#4a3a0a]">
                <b className="shrink-0">Pinned</b><span className="line-clamp-2 min-w-0 break-words">{p.body}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {waiting.length > 0 && (
        <ul aria-label="New replies" className="max-h-24 shrink-0 overflow-y-auto border-b border-line bg-spruce/10">
          {waiting.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => goTo(r.id)} className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm text-spruce">
                <b className="shrink-0">{count(r.count, "new reply", "new replies")}</b><span className="truncate">{r.body}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative min-h-0 flex-1">
        <div ref={feed} tabIndex={0} role="log" aria-label="Messages" className="h-full overflow-y-auto overscroll-contain px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-spruce/40 focus-visible:ring-inset"
          onScroll={(e) => { const el = e.currentTarget; if (below && el.scrollHeight - el.scrollTop - el.clientHeight < 80) setBelow(false); }}>
          {data.more && (
            <div className="text-center">
              <button type="button" className="btn-quiet" onClick={() => {
                const el = feed.current!;
                const more = Math.max(limit, data.items.length) + PAGE;
                setLimit(more);
                void load({ limit: more, scroll: { to: "keep", fromEnd: el.scrollHeight - el.scrollTop } });
              }}>Show earlier</button>
            </div>
          )}
          {data.items.length === 0 && (
            <p className="py-6 text-center text-sm text-muted">
              {show === "events" ? "Nothing has happened here yet. Replaced parts and locks show up on their own." : `No messages yet. Everything about ${propertyName} can live here.`}
            </p>
          )}
          <ul className="space-y-3">
            {data.items.map((item, i) => (
              <li key={item.id} className="space-y-3">
                {days[i] !== days[i - 1] && (
                  <p className="flex items-center gap-3 text-xs font-bold text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{dayName(days[i], data.today)}</p>
                )}
                {item.type === "event"
                  ? <EventRow event={item} zone={zone} remove={canDelete ? () => act(deleteEvent(item.id)) : undefined} />
                  : <MessageRow message={item} open={openThreads.includes(item.id)} toggle={() => toggleThread(item.id)} {...shared} />}
              </li>
            ))}
          </ul>
        </div>
        {below && (
          <button type="button" className="absolute bottom-3 left-1/2 min-h-11 -translate-x-1/2 rounded-full bg-spruce px-4 text-sm font-semibold text-white shadow-lg"
            onClick={() => { const el = feed.current!; el.scrollTop = el.scrollHeight; setBelow(false); }}>New messages ↓</button>
        )}
      </div>

      {offline && <p role="status" className="bg-warn-soft px-4 py-2 text-sm text-warn">Not updating right now. Check your connection, or reload the page to sign in again.</p>}
      <div className="border-t border-line px-3 pt-3 pb-2">
        <Composer label={`Message ${propertyName}`} people={people} meId={meId}
          send={(body, tags) => {
            const next = show === "events" ? "all" : show; // so people see what they just posted
            setShow(next);
            return act(postMessage(propertyId, body, tags), { show: next, scroll: { to: "end" } });
          }} />
        <p className="mt-1 px-1 text-xs text-muted">Don&apos;t post codes or passwords here. The whole team can read this.</p>
      </div>
    </section>
  );
}

// The thread to open when a link points at one of its replies.
function threadOf(data: ChatData, id?: string) {
  const parent = data.items.find((i) => i.type === "message" && i.replies.length > 0 && (i.id === id || i.replies.some((r) => r.id === id)));
  return id && parent ? [parent.id] : [];
}

function EventRow({ event, zone, remove }: { event: ChatEvent; zone: string; remove?: () => Promise<Result> }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-3 rounded-xl bg-[#f3f7f5] py-1 pr-1 pl-3 text-sm text-ink">
      <span className="min-w-0 flex-1 py-1.5 break-words">{event.body}{event.actor && ` · ${event.actor}`}</span>
      <span className="text-xs text-muted">{clock(event.created_at, zone)}</span>
      {remove && <button type="button" className="min-h-11 min-w-11 rounded-xl text-muted hover:bg-white" aria-expanded={menu} aria-label={`More for this event: ${event.body}`} onClick={() => setMenu(!menu)}>•••</button>}
      {remove && menu && <RemoveButton label="Delete" name="this event" action={remove} />}
    </div>
  );
}

type RowProps = {
  message: Message; propertyId: string; people: Person[]; meId: string; zone: string; canPin: boolean; canDelete: boolean; linked?: string;
  act: (run: Promise<Result>) => Promise<Result>;
};

function MessageRow({ message: m, open, toggle, ...rest }: RowProps & { open: boolean; toggle: () => void }) {
  const { propertyId, people, meId, act } = rest;
  return (
    <div>
      <Bubble message={m} {...rest}>
        <button type="button" className="btn-quiet -ml-3" aria-expanded={open} onClick={toggle}>
          {open ? "Close thread" : m.replies.length ? count(m.replies.length, "reply", "replies") : "Reply"}
        </button>
      </Bubble>
      {open && (
        <div className="mt-1 ml-4 space-y-3 border-l-2 border-line pl-4">
          {m.replies.map((r) => <Bubble key={r.id} message={r} {...rest} />)}
          <Composer label="Reply in thread" people={people} meId={meId} autoFocus send={(body, tags) => act(postMessage(propertyId, body, tags, m.id))} />
        </div>
      )}
    </div>
  );
}

function Bubble({ message: m, people, meId, zone, canPin, canDelete, linked, act, children }: RowProps & { children?: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const reply = !children;
  const author = m.author ?? "Someone who left";
  const pins = canPin && !reply;
  const run = async (work: Promise<Result>) => setError((await act(work).catch(() => ({ error: "That didn't work. Try again." })))?.error);

  return (
    <article id={`message-${m.id}`} aria-label={`${author}, ${clock(m.created_at, zone)}`} className={`flex gap-3 rounded-xl ${m.id === linked ? "bg-gold/20 p-2" : ""}`}>
      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${m.mine ? "bg-spruce text-white" : "bg-[#e6efeb] text-spruce"}`}>{author[0].toUpperCase()}</span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <b>{author}</b>
          <span className="text-xs text-muted">{clock(m.created_at, zone)}{m.edited && " · edited"}{m.pinned && " · pinned"}</span>
        </p>
        {editing ? (
          <Composer label="Edit your message" people={people} meId={meId} initial={m.body} picked={m.mentions.map((x) => x.id)} autoFocus submit="Save"
            cancel={() => setEditing(false)}
            send={async (body, tags) => { const result = await act(editMessage(m.id, body, tags)); if (!result?.error) setEditing(false); return result; }} />
        ) : <Body message={m} />}
        {!editing && (
          <div className="flex flex-wrap items-center">
            {children}
            {(m.editable || pins || canDelete) && (
              <button type="button" className="min-h-11 min-w-11 rounded-xl text-muted hover:bg-ground" aria-expanded={menu} aria-label={`More for ${author}'s message`} onClick={() => setMenu(!menu)}>•••</button>
            )}
            {menu && (
              <>
                {m.editable && <button type="button" className="btn-quiet" onClick={() => { setEditing(true); setMenu(false); }}>Edit</button>}
                {pins && <button type="button" className="btn-quiet" onClick={() => { setMenu(false); void run(pinMessage(m.id, !m.pinned)); }}>{m.pinned ? "Unpin" : "Pin"}</button>}
                {canDelete && <RemoveButton label="Delete" name={m.replies.length ? `this message and ${count(m.replies.length, "reply", "replies")}` : "this message"} action={() => act(deleteMessage(m.id))} />}
              </>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </article>
  );
}

function Body({ message }: { message: Message }) {
  return (
    <p className="text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap">
      {splitNames(message.body, message.mentions).map((part, i) =>
        typeof part !== "string"
          ? <span key={i} className={`rounded px-1 font-semibold ${part.me ? "bg-gold/40 text-ink" : "bg-spruce/10 text-spruce"}`}>@{part.label}</span>
          : part.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).map((text, j) =>
              j % 2 ? <a key={`${i}-${j}`} href={text} target="_blank" rel="noreferrer" className="[overflow-wrap:anywhere] text-spruce underline">{text}</a> : text))}
    </p>
  );
}
