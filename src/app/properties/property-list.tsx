"use client";
import Link from "next/link";
import { useState } from "react";

export type Row = { id: string; name: string; unread: number; type: string | null; status: string; place: string; size: string; alert: string | null };

export function PropertyList({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => `${r.name} ${r.place}`.toLowerCase().includes(q));
  return (
    <div className="space-y-4">
      <label className="field">
        <span className="sr-only">Search properties</span>
        <input type="search" placeholder="Search by name or address" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {shown.length === 0 && <p className="text-muted">No property matches “{query}”.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <li key={r.id}>
            <Link href={`/properties/${r.id}`} className="card block h-full hover:border-spruce">
              <span className="flex items-start justify-between gap-2">
                <span className="text-lg font-bold text-ink">{r.name}</span>
                {r.unread > 0 && <span className="shrink-0 rounded-full bg-spruce px-2.5 py-0.5 text-xs font-bold text-white">{r.unread} unread</span>}
                {r.status !== "active" && <span className="chip capitalize">{r.status}</span>}
              </span>
              {r.place && <span className="block text-sm text-muted">{r.place}</span>}
              <span className="mt-2 block text-sm text-ink">{[r.type, r.size].filter(Boolean).join(" · ") || "No details yet"}</span>
              {r.alert && <span className="mt-2 inline-block rounded-lg bg-warn-soft px-2 py-1 text-xs font-bold text-warn">{r.alert}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
