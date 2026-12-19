import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createCompany } from "./actions";
import { signOut } from "./login/actions";

type Membership = {
  org_id: string;
  display_name: string;
  organizations: { name: string } | null;
  profiles: { name: string; is_admin: boolean } | null;
};

export default async function Home() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const userId = claims.claims.sub;

  const { data: mine } = await supabase
    .from("memberships")
    .select("org_id, display_name, organizations(name), profiles(name, is_admin)")
    .eq("user_id", userId)
    .eq("active", true)
    .returns<Membership[]>();

  const current = mine?.[0];

  return (
    <main className="min-h-screen">
      <header className="bg-spruce text-white">
        <div className="mx-auto max-w-5xl px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-gold grid place-items-center text-spruce font-bold">K</div>
            <span className="font-bold">{current?.organizations?.name ?? "Keyring"}</span>
          </div>
          <form action={signOut}>
            <button className="text-sm text-white/80 hover:text-white">Sign out</button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8">
        {current ? <Workspace orgId={current.org_id} me={current} /> : <CreateCompany />}
      </div>
    </main>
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

async function Workspace({ orgId, me }: { orgId: string; me: Membership }) {
  const supabase = await createClient();
  const [{ data: team }, { data: roles }] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, display_name, active, profiles(name)")
      .eq("org_id", orgId)
      .order("display_name")
      .returns<{ id: string; display_name: string; active: boolean; profiles: { name: string } | null }[]>(),
    supabase.from("profiles").select("id, name, is_admin").eq("org_id", orgId).order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Welcome, {me.display_name}</h1>
        <p className="text-muted">Your role: {me.profiles?.name}</p>
      </div>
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
