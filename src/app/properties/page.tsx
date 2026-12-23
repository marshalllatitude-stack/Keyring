import type { Metadata } from "next";
import { PropertyHeaderFields } from "@/components/fields";
import { Sheet } from "@/components/sheet";
import { Shell } from "@/components/shell";
import { count } from "@/lib/format";
import { loadHeader } from "@/lib/chat-data";
import { requireCompany } from "@/lib/session";
import { addProperty } from "./actions";
import { PropertyList } from "./property-list";

export const metadata: Metadata = { title: "Properties · Keyring" };

export default async function PropertiesPage() {
  const { supabase, me, can } = await requireCompany();
  const [properties, picks, parts, header] = await Promise.all([
    supabase.from("properties").select("id, name, type_id, status, address, city, bedrooms, bathrooms, sleeps").eq("org_id", me.org_id).order("name"),
    supabase.from("picklist_values").select("id, label, active").eq("org_id", me.org_id).eq("list", "property_type").order("position"),
    supabase.from("part_status").select("property_id").eq("org_id", me.org_id).in("due_status", ["overdue", "due_soon"]),
    loadHeader(),
  ]);
  if (properties.error) throw new Error(properties.error.message);

  const types = picks.data ?? [];
  const due = new Map<string, number>();
  parts.data?.forEach((p) => p.property_id && due.set(p.property_id, (due.get(p.property_id) ?? 0) + 1));
  const rows = properties.data.map((p) => ({
    id: p.id,
    name: p.name,
    unread: header?.unread.find((u) => u.property_id === p.id)?.unread ?? 0,
    status: p.status,
    type: types.find((t) => t.id === p.type_id)?.label ?? null,
    place: [p.address, p.city].filter(Boolean).join(", "),
    size: [p.bedrooms !== null && `${p.bedrooms} bd`, p.bathrooms !== null && `${p.bathrooms} ba`, p.sleeps !== null && `sleeps ${p.sleeps}`].filter(Boolean).join(" · "),
    alert: due.has(p.id) ? `${count(due.get(p.id)!, "part")} due` : null,
  })).sort((a, b) => Number(a.status === "former") - Number(b.status === "former"));

  const add = can("properties", "create") && (
    <Sheet label="+ Add property" title="Add a property" submit="Add property" look="gold" action={addProperty}>
      <PropertyHeaderFields types={types.filter((t) => t.active)} />
    </Sheet>
  );

  return (
    <Shell company={me.organizations?.name ?? "Keyring"} active="properties">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Properties</h1>
          {rows.length > 0 && <p className="text-muted">{count(rows.length, "property", "properties")}</p>}
        </div>
        {rows.length > 0 && add}
      </div>
      {rows.length > 0 ? <PropertyList rows={rows} /> : (
        <div className="card max-w-lg space-y-3">
          <h2 className="text-lg font-bold">No properties yet</h2>
          <p className="text-muted">
            Each property gets one page for its door codes, vendors, appliances, filters and accounts, so nobody has to ask around.
          </p>
          {add || <p className="text-sm text-muted">Ask an Admin or Manager to add the first one.</p>}
        </div>
      )}
    </Shell>
  );
}
