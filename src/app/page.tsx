import Link from "next/link";
import { Shell } from "@/components/shell";
import { getSession } from "@/lib/session";
import { createCompany } from "./actions";

export default async function Home() {
  const { me } = await getSession();
  return (
    <Shell company={me?.organizations?.name ?? "Keyring"} active="home">
      {me ? <Workspace orgId={me.org_id} name={me.display_name} role={me.profiles?.name} /> : <CreateCompany />}
    </Shell>
  );
}

function CreateCompany() {
  return (
    <form action={createCompany} className="card max-w-md space-y-4">
      <h1 className="text-lg font-semibold text-ink">Set up your company</h1>
      <p className="text-sm text-muted">
        You&apos;ll be its first Admin. You can add your team and adjust roles next.
      </p>
      <label className="field">
        <span>Company name</span>
        <input name="company" required />
      </label>
      <label className="field">
        <span>Your name as your team will see it</span>
        <input name="display_name" required />
      </label>
      <button className="btn-primary w-full">Create company</button>
    </form>
  );
}

async function Workspace({ orgId, name, role }: { orgId: string; name: string; role?: string }) {
  const { supabase } = await getSession();
  const [{ data: team }, { data: roles }] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, display_name, active, profiles(name)")
      .eq("org_id", orgId)
      .order("display_name")
      ,
    supabase.from("profiles").select("id, name, is_admin").eq("org_id", orgId).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Welcome, {name}</h1>
        <p className="text-muted">Your role: {role}</p>
      </div>
      <Link href="/properties" className="card block hover:border-spruce">
        <span className="block text-lg font-bold">Properties</span>
        <span className="text-sm text-muted">Codes, vendors, appliances, filters and accounts for every property.</span>
      </Link>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card">
          <h2 className="font-semibold text-ink mb-3">Team</h2>
          <ul className="divide-y divide-line">
            {team?.map((m) => (
              <li key={m.id} className="py-2 flex justify-between text-sm">
                <span>{m.display_name}</span>
                <span className="text-muted">{m.profiles?.name}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2 className="font-semibold text-ink mb-3">Roles</h2>
          <ul className="divide-y divide-line">
            {roles?.map((r) => (
              <li key={r.id} className="py-2 flex justify-between text-sm">
                <span>{r.name}</span>
                {r.is_admin && <span className="chip">Full access</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
