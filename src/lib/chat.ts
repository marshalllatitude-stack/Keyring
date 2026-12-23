// Shapes and text rules for property chat, shared by the server and the browser.

export type Person = { id: string; name: string; email: string };
export type Show = "all" | "messages" | "events";

export type Message = {
  type: "message"; id: string; body: string; created_at: string; edited: boolean; pinned: boolean;
  author: string | null; mine: boolean; editable: boolean;
  mentions: { id: string; label: string; me: boolean }[]; replies: Message[];
};
export type ChatEvent = {
  type: "event"; id: string; kind: string; body: string; created_at: string; actor: string | null;
};
export type ChatData = {
  items: (Message | ChatEvent)[];
  more: boolean;
  pins: { id: string; body: string; author: string | null }[];
  latest: string | null;
  unread: number;
  new_replies: { id: string; body: string; count: number }[];
  today: string;
};

export type Notice = {
  id: string; message_id: string; property_id: string; property_name: string; author: string | null; body: string; created_at: string; unread: boolean;
};
export type HeaderData = { notices: Notice[]; unread: { property_id: string; unread: number }[]; today: string };

const wordChar = /[\p{L}\p{N}_]/u;

// Cuts text at each @name. Longest names go first, so "@Sam Lee" is never read as "@Sam".
export function splitNames<T extends { label: string }>(body: string, names: T[]): (string | T)[] {
  const byLength = [...names].sort((a, b) => b.label.length - a.label.length);
  const out: (string | T)[] = [];
  let from = 0;
  for (let i = body.indexOf("@"); i !== -1; i = body.indexOf("@", i + 1)) {
    if (i > 0 && wordChar.test(body[i - 1])) continue; // an email address
    const hit = byLength.find((n) => body.startsWith(n.label, i + 1) && !wordChar.test(body[i + 1 + n.label.length] ?? " "));
    if (!hit) continue;
    if (i > from) out.push(body.slice(from, i));
    out.push(hit);
    from = i + 1 + hit.label.length;
    i = from - 1;
  }
  if (from < body.length) out.push(body.slice(from));
  return out;
}

// Who a message tags. When two people share a name, the one picked from the list wins.
export function taggedIn(body: string, people: Person[], picked: string[]) {
  const names = [...people].sort((a, b) => Number(picked.includes(b.id)) - Number(picked.includes(a.id)))
    .map((p) => ({ id: p.id, label: p.name }));
  return [...new Set(splitNames(body, names).flatMap((part) => typeof part === "string" ? [] : [part.id]))];
}

// The @ search in progress at the cursor. It keeps going across spaces: "@Marshall T".
export function searchAt(text: string, cursor: number): { start: number; query: string } | null {
  const start = text.lastIndexOf("@", cursor - 1);
  if (start === -1 || (start > 0 && !/[\s(]/.test(text[start - 1]))) return null;
  const query = text.slice(start + 1, cursor);
  return query.length > 60 || query.includes("\n") ? null : { start, query };
}

// Matches name and email. Yourself comes last: you're rarely the one you want to tag.
export function findPeople(people: Person[], query: string, meId: string) {
  const q = query.toLowerCase();
  const rank = (p: Person) => {
    const name = p.name.toLowerCase(), email = p.email.toLowerCase();
    if (!q) return 0;
    if (q.trimEnd() !== q && name === q.trimEnd()) return -1; // finished typing the name: stop suggesting
    if (name.startsWith(q)) return 0;
    if (name.split(/\s+/).some((word) => word.startsWith(q))) return 1;
    if (email.startsWith(q)) return 2;
    return name.includes(q) || email.includes(q) ? 3 : -1;
  };
  return people.map((p) => ({ p, r: rank(p) })).filter((x) => x.r >= 0)
    .sort((a, b) => Number(a.p.id === meId) - Number(b.p.id === meId) || a.r - b.r || a.p.name.localeCompare(b.p.name))
    .map((x) => x.p).slice(0, 6);
}
