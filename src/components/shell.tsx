import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { loadHeader } from "@/lib/chat-data";
import { getSession } from "@/lib/session";
import { HeaderLive } from "./header-live";

export async function Shell({ company, active, children }: { company: string; active: "home" | "properties"; children: React.ReactNode }) {
  const [header, { me }] = await Promise.all([loadHeader(), getSession()]);
  return (
    <main className="min-h-screen">
      <header className="bg-spruce text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold font-bold text-spruce">K</span>
            <span className="truncate font-bold">{company}</span>
          </Link>
          <HeaderLive initial={header} active={active} zone={me?.organizations?.time_zone ?? "America/Denver"} />
          <form action={signOut} className="sm:order-last">
            <button className="min-h-11 text-sm text-white/80 hover:text-white">Sign out</button>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-6 sm:py-8">{children}</div>
    </main>
  );
}
