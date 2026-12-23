"use client";
import { useEffect, useEffectEvent } from "react";

// Runs while the page is in view: every few seconds, and right away when someone comes back to it.
export function usePoll(run: () => void, everyMs: number) {
  const tick = useEffectEvent(() => { if (document.visibilityState === "visible") run(); });
  useEffect(() => {
    const timer = setInterval(() => tick(), everyMs);
    const onReturn = () => tick();
    document.addEventListener("visibilitychange", onReturn);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onReturn); };
  }, [everyMs]);
}

// Null when signed out or offline: a signed-out request lands on the sign-in page, which isn't JSON.
export async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok || !response.headers.get("content-type")?.includes("json")) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export const HEADER_CHANGED = "keyring:header-changed";
