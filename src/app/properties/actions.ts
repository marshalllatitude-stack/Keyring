"use server";
import { refresh } from "next/cache";
import type { Result } from "@/components/sheet";
import { requireCompany } from "@/lib/session";

// Every write goes through the signed-in person's own database rights. Hiding a button is a courtesy;
// row-level security is what refuses.

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim() || null;
const number = (form: FormData, key: string) => {
  const value = text(form, key);
  return value === null ? null : Number(value);
};
const url = (form: FormData, key: string) => {
  const value = text(form, key);
  return value && !/^[a-z][a-z0-9+.-]*:/i.test(value) ? `https://${value}` : value;
};

type DbError = { code?: string; message: string } | null;

function explain(error: DbError): string {
  if (!error) return "";
  if (error.code === "P0001") return error.message; // raised by our own rules, already in plain words
  if (error.code === "23505") {
    if (error.message.includes("properties_name")) return "A property with that name already exists.";
    if (error.message.includes("vendors_name")) return "A vendor with that name already exists.";
    return "That's already on this property.";
  }
  if (error.code === "23514" && /url|website/.test(error.message)) return "That web address doesn't look right. It should start with https://";
  if (error.code === "23514" && error.message.includes("bathrooms")) return "Bathrooms go in halves, like 2 or 2.5.";
  if (["23514", "22P02", "22003", "22007", "22008"].includes(error.code ?? "")) return "One of the values isn't valid. Check the numbers and dates.";
  if (error.code === "42501") return "Your role doesn't allow that change.";
  console.error("Property save failed", error.code, error.message);
  return "That didn't save. Try again.";
}

// An update or delete the database filters out comes back as zero rows, not as an error.
function outcome({ data, error }: { data: unknown[] | null; error: DbError }): { error?: string } {
  if (error) return { error: explain(error) };
  if (!data?.length) return { error: "Nothing changed. Your role may not allow it, or someone removed it." };
  refresh();
  return {};
}

function propertyFields(form: FormData) {
  return {
    name: text(form, "name") ?? "",
    type_id: text(form, "type_id"),
    status: text(form, "status") ?? "active",
    address: text(form, "address"),
    city: text(form, "city"),
    state: text(form, "state"),
    postal_code: text(form, "postal_code"),
  };
}

export async function addProperty(form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const { data, error } = await supabase.from("properties")
    .insert({ ...propertyFields(form), org_id: me.org_id }).select("id").single();
  if (error) return { error: explain(error) };
  return { goto: `/properties/${data.id}` };
}

export async function saveHeader(id: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  return outcome(await supabase.from("properties").update(propertyFields(form)).eq("id", id).select("id"));
}

export async function deleteProperty(id: string): Promise<Result> {
  const { supabase } = await requireCompany();
  const { data, error } = await supabase.from("properties").delete().eq("id", id).select("id");
  if (error) return { error: explain(error) };
  if (!data.length) return { error: "Your role doesn't allow deleting properties." };
  return { goto: "/properties" };
}

export async function saveDetails(id: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  return outcome(await supabase.from("properties").update({
    bedrooms: number(form, "bedrooms"),
    bathrooms: number(form, "bathrooms"),
    sleeps: number(form, "sleeps"),
    levels: number(form, "levels"),
    guest_entries: number(form, "guest_entries"),
    hot_tub: form.get("hot_tub") === "on",
    lead_id: text(form, "lead_id"),
    pms_listing_id: text(form, "pms_listing_id"),
    notes: text(form, "notes"),
  }).eq("id", id).select("id"));
}

export async function saveBeds(id: string, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const beds = [...form.entries()].filter(([key]) => key.startsWith("bed_"))
    .map(([key, value]) => ({ type_id: key.slice(4), quantity: Number(value || 0) }));
  const keep = beds.filter((b) => b.quantity > 0);
  const drop = beds.filter((b) => b.quantity === 0).map((b) => b.type_id);
  if (keep.length) {
    const { error } = await supabase.from("property_beds").upsert(
      keep.map((b) => ({ ...b, org_id: me.org_id, property_id: id })), { onConflict: "org_id,property_id,type_id" });
    if (error) return { error: explain(error) };
  }
  if (drop.length) {
    const { error } = await supabase.from("property_beds").delete().eq("property_id", id).in("type_id", drop);
    if (error) return { error: explain(error) };
  }
  refresh();
}

/* Owner */

export async function setOwner(id: string, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const name = text(form, "name");
  if (!name) return outcome(await supabase.from("properties").update({ owner_id: null }).eq("id", id).select("id"));
  const { data: owners, error: readError } = await supabase.from("owners").select("id, name").eq("org_id", me.org_id);
  if (readError) return { error: explain(readError) };
  let ownerId = owners.find((o) => o.name.trim().toLowerCase() === name.toLowerCase())?.id;
  if (!ownerId) {
    const { data, error } = await supabase.from("owners").insert({ org_id: me.org_id, name }).select("id").single();
    if (error) return { error: explain(error) };
    ownerId = data.id;
  }
  return outcome(await supabase.from("properties").update({ owner_id: ownerId }).eq("id", id).select("id"));
}

export async function saveContact(ownerId: string, contactId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = { name: text(form, "name") ?? "", role_id: text(form, "role_id"), phone: text(form, "phone"), email: text(form, "email") };
  return outcome(contactId
    ? await supabase.from("contacts").update(fields).eq("id", contactId).select("id")
    : await supabase.from("contacts").insert({ ...fields, org_id: me.org_id, owner_id: ownerId }).select("id"));
}

/* Vendors */

export async function addVendor(id: string, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const name = text(form, "name");
  if (!name) return { error: "Type the vendor's name." };
  const { data: vendors, error: readError } = await supabase.from("vendors").select("id, name").eq("org_id", me.org_id);
  if (readError) return { error: explain(readError) };
  let vendorId = vendors.find((v) => v.name.trim().toLowerCase() === name.toLowerCase())?.id;
  if (!vendorId) {
    const { data, error } = await supabase.from("vendors")
      .insert({ org_id: me.org_id, name, trade_id: text(form, "trade_id"), phone: text(form, "phone"), email: text(form, "email") })
      .select("id").single();
    if (error) return { error: explain(error) };
    vendorId = data.id;
  }
  return outcome(await supabase.from("property_vendors").insert({ org_id: me.org_id, property_id: id, vendor_id: vendorId }).select("id"));
}

export async function saveVendor(vendorId: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  return outcome(await supabase.from("vendors").update({
    name: text(form, "name") ?? "", trade_id: text(form, "trade_id"), phone: text(form, "phone"), email: text(form, "email"),
  }).eq("id", vendorId).select("id"));
}

/* Links */

export async function saveLink(propertyId: string, linkId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = { label: text(form, "label") ?? "", url: url(form, "url") ?? "" };
  return outcome(linkId
    ? await supabase.from("property_links").update(fields).eq("id", linkId).select("id")
    : await supabase.from("property_links").insert({ ...fields, org_id: me.org_id, property_id: propertyId }).select("id"));
}

/* Appliances and parts */

export async function saveAsset(propertyId: string, assetId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = {
    name: text(form, "name") ?? "", location: text(form, "location"), make_model: text(form, "make_model"),
    serial_number: text(form, "serial_number"), purchased_on: text(form, "purchased_on"),
    purchased_from: text(form, "purchased_from"), warranty_ends: text(form, "warranty_ends"), notes: text(form, "notes"),
  };
  return outcome(assetId
    ? await supabase.from("property_assets").update(fields).eq("id", assetId).select("id")
    : await supabase.from("property_assets").insert({ ...fields, org_id: me.org_id, property_id: propertyId }).select("id"));
}

export async function savePart(propertyId: string, assetId: string, partId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = {
    name: text(form, "name") ?? "", spec: text(form, "spec"), spares_on_hand: number(form, "spares_on_hand"),
    replace_every_months: number(form, "replace_every_months"), buy_url: url(form, "buy_url"),
  };
  return outcome(partId
    ? await supabase.from("asset_parts").update(fields).eq("id", partId).select("id")
    : await supabase.from("asset_parts").insert({ ...fields, org_id: me.org_id, property_id: propertyId, asset_id: assetId }).select("id"));
}

export async function replacePart(partId: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("log_part_replacement", {
    p_part: partId,
    p_date: text(form, "date") ?? undefined,
    p_spares_used: number(form, "spares_used") ?? 0,
    p_note: text(form, "note") ?? undefined,
  });
  if (error) return { error: explain(error) };
  refresh();
}

export async function undoReplacement(replacementId: string): Promise<Result> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("undo_part_replacement", { p_replacement: replacementId });
  if (error) return { error: explain(error) };
  refresh();
}

/* Access codes */

export async function saveAccess(propertyId: string, itemId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = { kind_id: text(form, "kind_id") ?? "", notes: text(form, "notes") };
  const saved = itemId
    ? await supabase.from("property_access_items").update(fields).eq("id", itemId).select("id")
    : await supabase.from("property_access_items").insert({ ...fields, org_id: me.org_id, property_id: propertyId }).select("id");
  const result = outcome(saved);
  if (result.error) return result;
  const code = text(form, "code");
  const clear = form.get("clear") === "on";
  if (code || clear) {
    const { error } = await supabase.rpc("set_access_code", { p_item: saved.data![0].id, p_value: clear ? "" : code! });
    if (error) return { error: explain(error) };
  }
  return {};
}

export async function revealCodes(propertyId: string) {
  const { supabase } = await requireCompany();
  const { data, error } = await supabase.rpc("reveal_access_codes", { p_property: propertyId });
  if (error) return { error: explain(error) };
  return { values: Object.fromEntries(data.map((row) => [row.item_id, row.value])) };
}

/* Accounts */

const secretFields = ["account_number", "username", "password", "master_code", "security_answers"];

export async function saveAccount(propertyId: string, accountId: string | null, form: FormData): Promise<Result> {
  const { supabase, me } = await requireCompany();
  const fields = {
    kind_id: text(form, "kind_id") ?? "", provider: text(form, "provider") ?? "", account_holder: text(form, "account_holder"),
    phone: text(form, "phone"), website: url(form, "website"), notes: text(form, "notes"),
  };
  const saved = accountId
    ? await supabase.from("property_accounts").update(fields).eq("id", accountId).select("id")
    : await supabase.from("property_accounts").insert({ ...fields, org_id: me.org_id, property_id: propertyId }).select("id");
  const result = outcome(saved);
  if (result.error) return result;
  // Only what was typed is sent; empty boxes keep what's saved, "clear_" boxes erase it.
  const secrets: Record<string, string> = {};
  for (const key of secretFields) {
    const value = text(form, key);
    if (form.get(`clear_${key}`) === "on") secrets[key] = "";
    else if (value) secrets[key] = value;
  }
  if (Object.keys(secrets).length) {
    const { error } = await supabase.rpc("set_account_secrets", { p_account: saved.data![0].id, p_values: secrets });
    if (error) return { error: explain(error) };
  }
  return {};
}

export async function revealAccount(accountId: string) {
  const { supabase } = await requireCompany();
  const { data, error } = await supabase.rpc("reveal_account", { p_account: accountId });
  if (error) return { error: explain(error) };
  const row = data[0] ?? {};
  return { values: row as Record<string, string | null> };
}

/* Shared */

type Removable = "property_links" | "property_vendors" | "property_assets" | "asset_parts" | "property_access_items" | "property_accounts" | "contacts";
const removable: Removable[] = ["property_links", "property_vendors", "property_assets", "asset_parts", "property_access_items", "property_accounts", "contacts"];

export async function removeRow(table: Removable, id: string): Promise<Result> {
  if (!removable.includes(table)) return { error: "That can't be removed here." };
  const { supabase } = await requireCompany();
  return outcome(await supabase.from(table).delete().eq("id", id).select("id"));
}

export async function lockProperty(id: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("lock_record", { p_table: "properties", p_id: id, p_reason: text(form, "reason") ?? "" });
  if (error) return { error: explain(error) };
  refresh();
}

export async function unlockProperty(id: string, form: FormData): Promise<Result> {
  const { supabase } = await requireCompany();
  const { error } = await supabase.rpc("unlock_record", { p_table: "properties", p_id: id, p_reason: text(form, "reason") ?? "" });
  if (error) return { error: explain(error) };
  refresh();
}
