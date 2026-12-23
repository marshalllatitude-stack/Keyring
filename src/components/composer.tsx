"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { findPeople, searchAt, taggedIn, type Person } from "@/lib/chat";
import type { Result } from "./sheet";

// The message box, with the @ list. Used to post, reply and edit.
export function Composer({ label, people, meId, send, initial = "", picked: before = [], submit = "Send", cancel, autoFocus }: {
  label: string; people: Person[]; meId: string;
  send: (body: string, tags: string[]) => Promise<Result>;
  initial?: string; picked?: string[]; submit?: string; cancel?: () => void; autoFocus?: boolean;
}) {
  const [text, setText] = useState(initial);
  const [cursor, setCursor] = useState(initial.length);
  const [picked, setPicked] = useState(before);
  const [index, setIndex] = useState(0);
  const [closedAt, setClosedAt] = useState<number>(); // Escape or a pick closes the list for this @ only
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLTextAreaElement>(null);
  const moveTo = useRef<number>(null);
  const list = useId();

  const search = searchAt(text, cursor);
  const found = search && search.start !== closedAt ? findPeople(people, search.query, meId) : [];
  const chosen = Math.min(index, found.length - 1);

  useLayoutEffect(() => {
    const el = box.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`;
    if (moveTo.current !== null) { el.setSelectionRange(moveTo.current, moveTo.current); moveTo.current = null; }
  }, [text]);

  function pick(person: Person) {
    const start = search!.start + 1;
    setText(`${text.slice(0, start)}${person.name} ${text.slice(cursor).replace(/^ /, "")}`);
    moveTo.current = start + person.name.length + 1;
    setCursor(moveTo.current);
    setPicked([...picked, person.id]);
    setClosedAt(search!.start);
    setIndex(0);
    box.current?.focus();
  }

  async function onSend() {
    if (!text.trim() || pending) return;
    setPending(true);
    setError(undefined);
    const result = await send(text, taggedIn(text, people, picked)).catch(() => ({ error: "That didn't send. Check your connection and try again." }));
    setPending(false);
    if (result?.error) return setError(result.error); // the text stays in the box
    // Anything typed while it was sending stays.
    setText((now) => (now === text ? "" : now.startsWith(text) ? now.slice(text.length) : now));
    setPicked([]); setCursor(0); setClosedAt(undefined);
    box.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (found.length) {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) { e.preventDefault(); return setIndex((chosen + step + found.length) % found.length); }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); return pick(found[chosen]); }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return setClosedAt(search!.start); }
    }
    if (e.key === "Escape" && cancel) return cancel();
    // On a phone, Enter starts a new line and the button sends.
    if (e.key === "Enter" && !e.shiftKey && !window.matchMedia("(pointer: coarse)").matches) { e.preventDefault(); void onSend(); }
  }

  return (
    <form className="relative" onSubmit={(e) => { e.preventDefault(); void onSend(); }}>
      {found.length > 0 && (
        <ul id={list} role="listbox" aria-label="People" className="absolute bottom-full left-0 z-20 mb-1 max-h-64 w-full max-w-sm overflow-y-auto rounded-xl border border-line bg-white p-1 shadow-xl">
          {found.map((p, i) => (
            <li key={p.id} id={`${list}-${i}`} role="option" aria-selected={i === chosen}
              className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-lg px-3 py-1 ${i === chosen ? "bg-spruce/10" : ""}`}
              onPointerDown={(e) => e.preventDefault()} onClick={() => pick(p)} onPointerMove={() => setIndex(i)}>
              <span className="text-sm font-semibold">{p.name}{p.id === meId && " (you)"}</span>
              <span className="truncate text-xs text-muted">{p.email}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <textarea ref={box} rows={1} value={text} maxLength={5000} autoFocus={autoFocus} aria-label={label} placeholder={`${label}. @ to tag.`}
          aria-autocomplete="list" aria-controls={found.length ? list : undefined} aria-activedescendant={found.length ? `${list}-${chosen}` : undefined}
          className="min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-line bg-[#fbfaf7] px-3 py-2.5 text-base outline-none focus:border-spruce focus:ring-2 focus:ring-spruce/20"
          onChange={(e) => {
            const { value, selectionStart } = e.target;
            setText(value); setCursor(selectionStart); setIndex(0);
            // Back to a bare @, or none at all: offer the list again.
            if (closedAt !== undefined && (value[closedAt] !== "@" || selectionStart === closedAt + 1)) setClosedAt(undefined);
          }}
          onSelect={(e) => setCursor(e.currentTarget.selectionStart)} onKeyDown={onKeyDown} />
        {cancel && <button type="button" className="btn-quiet" onClick={cancel}>Cancel</button>}
        <button className="btn-primary min-h-11 disabled:opacity-50" disabled={pending || !text.trim()}>{pending ? "…" : submit}</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}
