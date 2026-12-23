"use client";
import { useState } from "react";

// On a phone the property page is two tabs, Chat and Details. On a computer both show side by side.
// Parts of the page opt in with the classes "on-chat" and "on-details" (globals.css).
export function PropertyTabs({ top, children }: { top: React.ReactNode; children: React.ReactNode }) {
  const [tab, setTab] = useState<"chat" | "details">("chat");
  return (
    <div data-tab={tab} className="property-tabs">
      {top}
      <div className="mb-3 flex border-b border-line lg:hidden" role="group" aria-label="Show">
        {(["chat", "details"] as const).map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}
            className={`min-h-11 flex-1 border-b-3 text-sm font-bold capitalize ${tab === name ? "border-gold text-ink" : "border-transparent text-muted"}`}>
            {name}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
