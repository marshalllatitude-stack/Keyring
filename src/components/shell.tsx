import Link from "next/link";
import { signOut } from "@/app/login/actions";

export function Shell({ company, active, children }: { company: string; active: "home" | "properties"; children: React.ReactNode }) {
  const tab = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold ${on ? "bg-white/15 text-white" : "text-white/80 hover:text-white"}`;
  return (
    <main className="min-h-screen">
      <header className="bg-spruce text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
          <Link href="/" className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gold font-bold text-spruce">K</span>
            <span className="truncate font-bold">{company}</span>
          </Link>
          <form action={signOut} className="sm:order-last">
            <button className="min-h-11 text-sm text-white/80 hover:text-white">Sign out</button>
          </form>
          <nav aria-label="Main" className="flex w-full gap-1 sm:w-auto">
            <Link href="/" className={tab(active === "home")} aria-current={active === "home" ? "page" : undefined}>Home</Link>
            <Link href="/properties" className={tab(active === "properties")} aria-current={active === "properties" ? "page" : undefined}>Properties</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-6 sm:py-8">{children}</div>
    </main>
  );
}
