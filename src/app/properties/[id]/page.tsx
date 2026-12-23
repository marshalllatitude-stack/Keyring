import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Area, Check, Field, Pick, PropertyHeaderFields } from "@/components/fields";
import { Chat } from "@/components/chat";
import { PropertyTabs } from "@/components/property-tabs";
import { AccessList, AccountDetails } from "@/components/reveal";
import { RemoveButton, Sheet } from "@/components/sheet";
import { Shell } from "@/components/shell";
import { count, day, todayIn } from "@/lib/format";
import { isId, loadChat } from "@/lib/chat-data";
import { requireCompany } from "@/lib/session";
import {
  addVendor, deleteProperty, lockProperty, removeRow, replacePart, revealAccount, revealCodes, saveAccess, saveAccount,
  saveAsset, saveBeds, saveContact, saveDetails, saveHeader, saveLink, savePart, saveVendor, setOwner, undoReplacement, unlockProperty,
} from "../actions";

export const metadata: Metadata = { title: "Property · Keyring" };

export default async function PropertyPage({ params, searchParams }: PageProps<"/properties/[id]">) {
  const { id } = await params;
  const { message } = await searchParams;
  const target = isId(message) ? message : undefined;
  if (!isId(id)) notFound();
  const { supabase, me, can, special } = await requireCompany();

  const { data: property, error } = await supabase.from("properties").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!property) notFound();
  const org = property.org_id;

  const [picks, team, owners, contacts, beds, propertyVendors, allVendors, links, assets, partRows, partStatus, replacements, access, accounts, locks, people, chat] =
    await Promise.all([
      supabase.from("picklist_values").select("id, list, label, active").eq("org_id", org).order("position"),
      supabase.from("memberships").select("id, display_name, active").eq("org_id", org).order("display_name"),
      supabase.from("owners").select("id, name").eq("org_id", org).order("name"),
      supabase.from("contacts").select("id, name, role_id, phone, email").eq("org_id", org).eq("owner_id", property.owner_id ?? id).order("created_at"),
      supabase.from("property_beds").select("type_id, quantity").eq("property_id", id),
      supabase.from("property_vendors").select("id, vendor_id").eq("property_id", id).order("created_at"),
      supabase.from("vendors").select("id, name, trade_id, phone, email, status").eq("org_id", org).order("name"),
      supabase.from("property_links").select("id, label, url").eq("property_id", id).order("created_at"),
      supabase.from("property_assets").select("*").eq("property_id", id).order("created_at"),
      supabase.from("asset_parts").select("id, buy_url").eq("property_id", id).order("created_at"),
      supabase.from("part_status").select("*").eq("property_id", id),
      supabase.from("part_replacements").select("id, part_id, replaced_on, replaced_by, spares_used, note, asset_parts!inner(property_id)")
        .eq("asset_parts.property_id", id).order("replaced_on", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("property_access_items").select("id, kind_id, notes, has_value").eq("property_id", id).order("created_at"),
      supabase.from("property_accounts").select("*").eq("property_id", id).order("created_at"),
      supabase.from("record_locks").select("reason, locked_at").eq("table_name", "properties").eq("record_id", id).is("unlocked_at", null).maybeSingle(),
      supabase.rpc("chat_people", { p_org: org }),
      loadChat(id, { include: target }),
    ]);
  const failed = [picks, team, owners, contacts, beds, propertyVendors, allVendors, links, assets, partRows, partStatus, replacements, access, accounts, locks, people].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  if (!chat) notFound(); // deleted a moment ago

  const locked = locks.data;
  const edit = can("properties", "edit") && !locked;
  const secrets = special("view_secrets");
  const seesOwners = can("owners", "read");
  const editsOwners = edit && can("owners", "edit");
  const editsVendors = edit && can("vendors", "edit");
  const zone = me.organizations?.time_zone ?? "America/Denver";

  const label = (pick: string | null) => picks.data!.find((p) => p.id === pick)?.label ?? null;
  // Retired values stay choosable only where they're already in use.
  const options = (list: string, current?: string | null) =>
    picks.data!.filter((p) => p.list === list && (p.active || p.id === current));
  const person = (member: string | null) => team.data!.find((t) => t.id === member)?.display_name ?? null;
  const owner = owners.data!.find((o) => o.id === property.owner_id);
  const vendors = propertyVendors.data!.flatMap((pv) => {
    const vendor = allVendors.data!.find((v) => v.id === pv.vendor_id);
    return vendor ? [{ ...vendor, linkId: pv.id }] : [];
  });
  const parts = partRows.data!.flatMap((row) => {
    const status = partStatus.data!.find((s) => s.part_id === row.id);
    return status ? [{ ...status, id: row.id, name: status.name ?? "", buy_url: row.buy_url }] : [];
  });
  const nextPart = parts.filter((p) => p.next_due).sort((a, b) => a.next_due!.localeCompare(b.next_due!))[0];
  const missing = access.data!.filter((a) => !a.has_value).length;
  const place = [property.address, property.city, [property.state, property.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const size = [
    property.bedrooms !== null && `${property.bedrooms} bd`, property.bathrooms !== null && `${property.bathrooms} ba`,
    property.sleeps !== null && `Sleeps ${property.sleeps}`,
  ].filter(Boolean).join(" · ");

  return (
    <Shell company={me.organizations?.name ?? "Keyring"} active="properties">
      <PropertyTabs top={<>
      <Link href="/properties" className="on-details inline-flex min-h-11 items-center text-sm font-semibold text-spruce hover:underline">← All properties</Link>

      <header className="property-header mb-4 rounded-2xl bg-[#2b3a35] p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            {place && <p className="on-details text-sm text-[#c9d3ce]">{place}</p>}
            <h1 className="text-2xl font-extrabold break-words sm:text-3xl">{property.name}</h1>
            <p className="on-details mt-2 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-[#d7f0e4] px-3 py-1 font-bold text-[#12432f] capitalize">{property.status}</span>
              {[label(property.type_id), size].filter(Boolean).map((t) => <span key={t} className="rounded-full bg-white/15 px-3 py-1">{t}</span>)}
            </p>
          </div>
          {edit && (
            <Sheet label="Edit" ariaLabel="Edit name and address" title="Name and address" look="outline" action={saveHeader.bind(null, id)}>
              <PropertyHeaderFields types={options("property_type", property.type_id)} value={property} />
            </Sheet>
          )}
        </div>
      </header>

      {locked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f2d58a] bg-warn-soft p-4 text-sm text-warn">
          <p><b>This property is locked.</b> {locked.reason}</p>
          {special("lock_records") && (
            <Sheet label="Unlock" title={`Unlock ${property.name}`} submit="Unlock" look="outline" action={unlockProperty.bind(null, id)}>
              <Field label="Why are you unlocking it?" name="reason" required />
            </Sheet>
          )}
        </div>
      )}
      </>}>
      <dl className="on-details mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {seesOwners && <Fact label="Owner" value={owner?.name ?? "Not set"} warn={!owner} />}
        <Fact label="Lead" value={person(property.lead_id) ?? "Not set"} warn={!property.lead_id} />
        <Fact label="Next part due" value={nextPart ? `${nextPart.name}, ${day(nextPart.next_due)}` : "Nothing scheduled"}
          warn={nextPart?.due_status === "overdue" || nextPart?.due_status === "due_soon"} />
        {secrets && <Fact label="Access" value={!access.data!.length ? "Not started" : missing ? `${count(missing, "code")} missing` : "All codes saved"} warn={!access.data!.length || missing > 0} />}
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="on-chat">
          <Chat propertyId={id} propertyName={property.name} initial={chat} people={people.data!} meId={me.id} zone={zone} target={target}
            canPin={can("properties", "edit")} canDelete={Boolean(me.profiles?.is_admin)} />
        </div>

        <div className="on-details grid gap-4">
        {secrets && (
          <Section title="Entry and access" add={edit && (
            <Sheet label="+ Add" ariaLabel="Add an access code" title="Add an access code" action={saveAccess.bind(null, id, null)}>
              <AccessFields kinds={options("access_kind")} />
            </Sheet>
          )}>
            {access.data!.length ? (
              <AccessList load={revealCodes.bind(null, id)} items={access.data!.map((a) => ({
                id: a.id, kind: label(a.kind_id) ?? "Code", notes: a.notes, hasValue: a.has_value,
                controls: edit && (
                  <Controls>
                    <Sheet label="Edit" ariaLabel={`Edit ${label(a.kind_id)}`} title={`Edit ${label(a.kind_id)}`} action={saveAccess.bind(null, id, a.id)}>
                      <AccessFields kinds={options("access_kind", a.kind_id)} value={a} />
                    </Sheet>
                    <RemoveButton name={label(a.kind_id) ?? "code"} action={removeRow.bind(null, "property_access_items", a.id)} />
                  </Controls>
                ),
              }))} />
            ) : <Empty>Door, garage and lockbox codes, Wi-Fi and key fobs. Only roles you allow can see them.</Empty>}
          </Section>
        )}

        <Section title="Property details" add={edit && (
          <span className="flex">
            <Sheet label="Beds" ariaLabel="Edit beds" title="Beds" action={saveBeds.bind(null, id)}>
              <div className="grid grid-cols-2 gap-4">
                {options("bed_type").concat(picks.data!.filter((p) => p.list === "bed_type" && !p.active && beds.data!.some((b) => b.type_id === p.id))).map((t) => (
                  <Field key={t.id} label={t.label} name={`bed_${t.id}`} type="number" min={0} max={50} inputMode="numeric"
                    defaultValue={beds.data!.find((b) => b.type_id === t.id)?.quantity ?? 0} />
                ))}
              </div>
            </Sheet>
            <Sheet label="Edit" ariaLabel="Edit property details" title="Property details" action={saveDetails.bind(null, id)}>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label="Bedrooms" name="bedrooms" type="number" min={0} inputMode="numeric" defaultValue={property.bedrooms ?? ""} />
                <Field label="Bathrooms" name="bathrooms" type="number" min={0} max={99} step={0.5} inputMode="decimal" defaultValue={property.bathrooms ?? ""} />
                <Field label="Sleeps" name="sleeps" type="number" min={0} inputMode="numeric" defaultValue={property.sleeps ?? ""} />
                <Field label="Levels" name="levels" type="number" min={0} inputMode="numeric" defaultValue={property.levels ?? ""} />
                <Field label="Guest entries" name="guest_entries" type="number" min={0} inputMode="numeric" defaultValue={property.guest_entries ?? ""} />
              </div>
              <Check label="Has a hot tub" name="hot_tub" defaultChecked={property.hot_tub} />
              <Pick label="Lead" name="lead_id" defaultValue={property.lead_id}
                options={team.data!.filter((t) => t.active || t.id === property.lead_id).map((t) => ({ id: t.id, label: t.display_name }))} />
              <Field label="PMS listing ID" name="pms_listing_id" defaultValue={property.pms_listing_id ?? ""} />
              <Area label="Notes" name="notes" defaultValue={property.notes} hint="Everyone on the team can read this. Put codes under Entry and access." />
            </Sheet>
          </span>
        )}>
          <Lines rows={[
            ["Bedrooms", property.bedrooms], ["Bathrooms", property.bathrooms], ["Sleeps", property.sleeps],
            ["Beds", beds.data!.map((b) => `${b.quantity} ${label(b.type_id)}`).join(", ") || null],
            ["Levels", property.levels], ["Guest entries", property.guest_entries], ["Hot tub", property.hot_tub ? "Yes" : "No"],
            ["Lead", person(property.lead_id)], ["PMS listing ID", property.pms_listing_id], ["Notes", property.notes],
          ]} />
        </Section>

        </div>

        {seesOwners && (
          <Section title="Owner" add={editsOwners && (
            <Sheet label={owner ? "Change" : "+ Set owner"} ariaLabel="Set the owner" title="Owner" action={setOwner.bind(null, id)}>
              <Field label="Owner name" name="name" list="owners" defaultValue={owner?.name ?? ""}
                hint="Pick an existing owner or type a new one. A person, couple, LLC or trust. Leave blank for none." />
              <datalist id="owners">{owners.data!.map((o) => <option key={o.id} value={o.name} />)}</datalist>
            </Sheet>
          )}>
            {owner ? (
              <>
                <p className="font-bold">{owner.name}</p>
                <ul className="divide-y divide-line">
                  {contacts.data!.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{c.name}</p>
                        {c.role_id && <p className="text-sm text-muted">{label(c.role_id)}</p>}
                        <Reach phone={c.phone} email={c.email} />
                      </div>
                      {editsOwners && (
                        <Controls>
                          <Sheet label="Edit" ariaLabel={`Edit ${c.name}`} title={`Edit ${c.name}`} action={saveContact.bind(null, owner.id, c.id)}>
                            <ContactFields roles={options("contact_role", c.role_id)} value={c} />
                          </Sheet>
                          <RemoveButton name={c.name} action={removeRow.bind(null, "contacts", c.id)} />
                        </Controls>
                      )}
                    </li>
                  ))}
                </ul>
                {editsOwners && (
                  <Sheet label="+ Add contact" title={`Add a contact for ${owner.name}`} action={saveContact.bind(null, owner.id, null)}>
                    <ContactFields roles={options("contact_role")} />
                  </Sheet>
                )}
              </>
            ) : <Empty>Who owns this property and how to reach them.</Empty>}
          </Section>
        )}

        <Section title="Key vendors" add={editsVendors && (
          <Sheet label="+ Add" ariaLabel="Add a vendor" title="Add a vendor" submit="Add vendor" action={addVendor.bind(null, id)}>
            <Field label="Company name" name="name" list="vendors" required hint="Start typing. Pick a vendor you already have, or type a new one." />
            <datalist id="vendors">{allVendors.data!.filter((v) => !vendors.some((x) => x.id === v.id)).map((v) => <option key={v.id} value={v.name} />)}</datalist>
            <p className="text-sm text-muted">Only needed for a new vendor:</p>
            <VendorFields trades={options("vendor_trade")} />
          </Sheet>
        )}>
          {vendors.length ? (
            <ul className="divide-y divide-line">
              {vendors.map((v) => (
                <li key={v.linkId} className="flex flex-wrap items-center gap-x-3 py-2">
                  <div className="min-w-0 flex-1">
                    {v.trade_id && <p className="text-sm text-muted">{label(v.trade_id)}</p>}
                    <p className="font-semibold">{v.name}</p>
                    <Reach phone={v.phone} email={v.email} />
                  </div>
                  {editsVendors && (
                    <Controls>
                      <Sheet label="Edit" ariaLabel={`Edit ${v.name}`} title={`Edit ${v.name}`} action={saveVendor.bind(null, v.id)}>
                        <p className="text-sm text-muted">Changes show on every property that uses this vendor.</p>
                        <Field label="Company name" name="name" required defaultValue={v.name} />
                        <VendorFields trades={options("vendor_trade", v.trade_id)} value={v} />
                      </Sheet>
                      <RemoveButton name={v.name} action={removeRow.bind(null, "property_vendors", v.linkId)} />
                    </Controls>
                  )}
                </li>
              ))}
            </ul>
          ) : <Empty>The plumber, electrician and others you call for this property.</Empty>}
        </Section>

        <div className="lg:col-span-2">
          <Section title="Appliances and parts" add={edit && (
            <Sheet label="+ Add" ariaLabel="Add an appliance" title="Add an appliance" action={saveAsset.bind(null, id, null)}><AssetFields /></Sheet>
          )}>
            {assets.data!.length ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {assets.data!.map((a) => (
                  <li key={a.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-bold">{a.name}</h3>
                        <p className="text-sm text-muted">{[a.location, a.make_model].filter(Boolean).join(" · ")}</p>
                      </div>
                      {edit && (
                        <Controls>
                          <Sheet label="Edit" ariaLabel={`Edit ${a.name}`} title={`Edit ${a.name}`} action={saveAsset.bind(null, id, a.id)}><AssetFields value={a} /></Sheet>
                          <RemoveButton name={a.name} action={removeRow.bind(null, "property_assets", a.id)} />
                        </Controls>
                      )}
                    </div>
                    {(a.serial_number || a.warranty_ends || a.purchased_on || a.purchased_from || a.notes) && (
                      <Lines rows={[["Serial number", a.serial_number], ["Purchased", [day(a.purchased_on), a.purchased_from].filter(Boolean).join(", ") || null], ["Warranty ends", day(a.warranty_ends)], ["Notes", a.notes]]} skipEmpty />
                    )}
                    <ul className="mt-2 divide-y divide-line border-t border-line">
                      {parts.filter((p) => p.asset_id === a.id).map((p) => {
                        const history = replacements.data!.filter((r) => r.part_id === p.id);
                        return (
                          <li key={p.id} className="space-y-1 py-3">
                            <div className="flex flex-wrap items-center gap-x-3">
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold">{p.name}</p>
                                {p.spec && <p className="text-sm text-muted">{p.spec}</p>}
                              </div>
                              {!locked && (
                                <Sheet label="Replaced" ariaLabel={`Log ${p.name} replaced`} title={`${p.name} replaced`} submit="Log it" look="outline" action={replacePart.bind(null, p.id)}>
                                  <Field label="Date" name="date" type="date" required defaultValue={todayIn(zone)} max={todayIn(zone)} />
                                  <Field label="Spares used" name="spares_used" type="number" min={0} inputMode="numeric" defaultValue={1} required />
                                  <Field label="Note" name="note" />
                                </Sheet>
                              )}
                            </div>
                            <p className="flex flex-wrap gap-x-3 text-sm">
                              <Due status={p.due_status} date={p.next_due} months={p.replace_every_months} />
                              <Spares status={p.spares_status} n={p.spares_on_hand} />
                              {p.last_replaced && <span className="text-muted">Last replaced {day(p.last_replaced)}</span>}
                              {p.buy_url && <a className="font-semibold text-spruce underline" href={p.buy_url} target="_blank" rel="noreferrer">Buy</a>}
                            </p>
                            {edit && (
                              <Controls>
                                <Sheet label="Edit" ariaLabel={`Edit ${p.name}`} title={`Edit ${p.name}`} action={savePart.bind(null, id, a.id, p.id)}><PartFields value={p} /></Sheet>
                                <RemoveButton name={p.name} action={removeRow.bind(null, "asset_parts", p.id)} />
                              </Controls>
                            )}
                            {history.length > 0 && (
                              <details className="text-sm">
                                <summary className="min-h-11 cursor-pointer py-3 font-semibold text-spruce">History ({history.length})</summary>
                                <ul className="space-y-1">
                                  {history.map((r) => (
                                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                                      <span>{day(r.replaced_on)} · {person(r.replaced_by) ?? "Someone who left"} · {count(r.spares_used, "spare")} used{r.note && ` · ${r.note}`}</span>
                                      {can("properties", "delete") && !locked && <RemoveButton label="Undo" name={`${day(r.replaced_on)} replacement`} action={undoReplacement.bind(null, r.id)} />}
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {edit && (
                      <Sheet label="+ Add part" ariaLabel={`Add a part to ${a.name}`} title={`Add a part to ${a.name}`} action={savePart.bind(null, id, a.id, null)}><PartFields /></Sheet>
                    )}
                  </li>
                ))}
              </ul>
            ) : <Empty>Appliances and the filters, batteries and other parts they use, with a reminder of when each is due.</Empty>}
          </Section>
        </div>

        <Section title="Accounts" add={edit && (
          <Sheet label="+ Add" ariaLabel="Add an account" title="Add an account" action={saveAccount.bind(null, id, null)}>
            <AccountFields kinds={options("account_kind")} secrets={secrets} />
          </Sheet>
        )}>
          {accounts.data!.length ? (
            <ul className="divide-y divide-line">
              {accounts.data!.map((a) => (
                <li key={a.id} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-start gap-x-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-muted">{label(a.kind_id)}</p>
                      <p className="font-semibold">{a.provider}</p>
                      {a.account_holder && <p className="text-sm">In the name of {a.account_holder}</p>}
                      <Reach phone={a.phone} />
                      {a.website && <a className="inline-flex min-h-11 items-center text-sm font-semibold break-all text-spruce underline" href={a.website} target="_blank" rel="noreferrer">Website</a>}
                      {a.notes && <p className="text-sm whitespace-pre-wrap text-muted">{a.notes}</p>}
                    </div>
                    {edit && (
                      <Controls>
                        <Sheet label="Edit" ariaLabel={`Edit ${a.provider}`} title={`Edit ${a.provider}`} action={saveAccount.bind(null, id, a.id)}>
                          <AccountFields kinds={options("account_kind", a.kind_id)} secrets={secrets} value={a} />
                        </Sheet>
                        <RemoveButton name={a.provider} action={removeRow.bind(null, "property_accounts", a.id)} />
                      </Controls>
                    )}
                  </div>
                  {secrets && (a.has_secrets
                    ? <AccountDetails provider={a.provider} load={revealAccount.bind(null, a.id)} />
                    : <p className="text-sm font-bold text-warn">No login saved yet</p>)}
                </li>
              ))}
            </ul>
          ) : <Empty>Internet, utility, smart lock and alarm accounts for this property.</Empty>}
        </Section>

        <Section title="Links" add={edit && (
          <Sheet label="+ Add" ariaLabel="Add a link" title="Add a link" action={saveLink.bind(null, id, null)}><LinkFields /></Sheet>
        )}>
          {links.data!.length ? (
            <ul className="divide-y divide-line">
              {links.data!.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-x-3 py-1">
                  <a className="flex min-h-11 min-w-0 flex-1 items-center font-semibold break-words text-spruce underline" href={l.url} target="_blank" rel="noreferrer">{l.label}</a>
                  {edit && (
                    <Controls>
                      <Sheet label="Edit" ariaLabel={`Edit ${l.label}`} title={`Edit ${l.label}`} action={saveLink.bind(null, id, l.id)}><LinkFields value={l} /></Sheet>
                      <RemoveButton name={l.label} action={removeRow.bind(null, "property_links", l.id)} />
                    </Controls>
                  )}
                </li>
              ))}
            </ul>
          ) : <Empty>The Drive folder, the listing and anything else you open often.</Empty>}
        </Section>
      </div>

      {!locked && (special("lock_records") || can("properties", "delete")) && (
        <div className="on-details mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {special("lock_records") && (
            <Sheet label="Lock this property" title={`Lock ${property.name}`} submit="Lock" action={lockProperty.bind(null, id)}>
              <p className="text-sm text-muted">Nobody can change this property&apos;s details until an Admin unlocks it. Chat stays open.</p>
              <Field label="Why are you locking it?" name="reason" required />
            </Sheet>
          )}
          {can("properties", "delete") && <RemoveButton label="Delete" name={`${property.name} and everything on this page`} action={deleteProperty.bind(null, id)} />}
        </div>
      )}
      </PropertyTabs>
    </Shell>
  );
}

function Section({ title, add, children }: { title: string; add?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card on-details" aria-label={title}>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {add}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3">
      <dt className="text-xs font-bold tracking-wide text-muted uppercase">{label}</dt>
      <dd className={`text-sm font-bold break-words ${warn ? "text-warn" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

function Controls({ children }: { children: React.ReactNode }) {
  return <span className="flex flex-wrap items-center">{children}</span>;
}

function Lines({ rows, skipEmpty }: { rows: [string, string | number | null][]; skipEmpty?: boolean }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.filter(([, value]) => !skipEmpty || value !== null).map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 py-2">
          <dt className="shrink-0 text-muted">{name}</dt>
          <dd className="min-w-0 text-right font-semibold break-words whitespace-pre-wrap">{value ?? <span className="font-normal text-muted">Not set</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

function Reach({ phone, email }: { phone?: string | null; email?: string | null }) {
  if (!phone && !email) return null;
  return (
    <p className="flex flex-wrap gap-x-4 text-sm font-semibold text-spruce">
      {phone && <a className="inline-flex min-h-11 items-center underline" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>}
      {email && <a className="inline-flex min-h-11 items-center break-all underline" href={`mailto:${email}`}>{email}</a>}
    </p>
  );
}

function Due({ status, date, months }: { status: string | null; date: string | null; months: number | null }) {
  if (status === "overdue") return <span className="font-bold text-red-700">Overdue since {day(date)}</span>;
  if (status === "due_soon") return <span className="font-bold text-warn">Due {day(date)}</span>;
  if (status === "ok") return <span>Due {day(date)}</span>;
  return <span className="text-muted">{months ? `Every ${count(months, "month")}, not logged yet` : "No schedule"}</span>;
}

function Spares({ status, n }: { status: string | null; n: number | null }) {
  if (status === "unknown") return <span className="text-muted">Spares not counted</span>;
  const look = status === "out" ? "font-bold text-red-700" : status === "low" ? "font-bold text-warn" : "";
  return <span className={look}>{n === 0 ? "No spares" : count(n ?? 0, "spare")}</span>;
}

type Option = { id: string; label: string };

function AccessFields({ kinds, value }: { kinds: Option[]; value?: { kind_id: string; notes: string | null; has_value: boolean } }) {
  return (
    <>
      <Pick label="What is it for?" name="kind_id" options={kinds} defaultValue={value?.kind_id} required />
      <Field label="Code or value" name="code" autoComplete="off" spellCheck={false} hint={value?.has_value ? "Leave blank to keep the saved one." : undefined} />
      {value?.has_value && <Check label="Erase the saved code" name="clear" />}
      <Field label="Where it is or how it works" name="notes" defaultValue={value?.notes ?? ""} hint="Don't put the code here." />
    </>
  );
}

function ContactFields({ roles, value }: { roles: Option[]; value?: { name: string; role_id: string | null; phone: string | null; email: string | null } }) {
  return (
    <>
      <Field label="Name" name="name" required defaultValue={value?.name} />
      <Pick label="Role" name="role_id" options={roles} defaultValue={value?.role_id} />
      <Field label="Phone" name="phone" type="tel" defaultValue={value?.phone ?? ""} />
      <Field label="Email" name="email" type="email" defaultValue={value?.email ?? ""} />
    </>
  );
}

function VendorFields({ trades, value }: { trades: Option[]; value?: { trade_id: string | null; phone: string | null; email: string | null } }) {
  return (
    <>
      <Pick label="Trade" name="trade_id" options={trades} defaultValue={value?.trade_id} />
      <Field label="Phone" name="phone" type="tel" defaultValue={value?.phone ?? ""} />
      <Field label="Email" name="email" type="email" defaultValue={value?.email ?? ""} />
    </>
  );
}

function LinkFields({ value }: { value?: { label: string; url: string } }) {
  return (
    <>
      <Field label="Name" name="label" required defaultValue={value?.label} />
      <Field label="Web address" name="url" required inputMode="url" defaultValue={value?.url} />
    </>
  );
}

function AssetFields({ value }: { value?: { name: string; location: string | null; make_model: string | null; serial_number: string | null; purchased_on: string | null; purchased_from: string | null; warranty_ends: string | null; notes: string | null } }) {
  return (
    <>
      <Field label="Appliance" name="name" required defaultValue={value?.name} hint="Furnace, refrigerator, front door lock…" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Location" name="location" defaultValue={value?.location ?? ""} />
        <Field label="Make and model" name="make_model" defaultValue={value?.make_model ?? ""} />
        <Field label="Serial number" name="serial_number" defaultValue={value?.serial_number ?? ""} />
        <Field label="Purchased from" name="purchased_from" defaultValue={value?.purchased_from ?? ""} />
        <Field label="Purchase date" name="purchased_on" type="date" defaultValue={value?.purchased_on ?? ""} />
        <Field label="Warranty ends" name="warranty_ends" type="date" defaultValue={value?.warranty_ends ?? ""} />
      </div>
      <Area label="Notes" name="notes" defaultValue={value?.notes} />
    </>
  );
}

function PartFields({ value }: { value?: { name: string; spec: string | null; spares_on_hand: number | null; replace_every_months: number | null; buy_url: string | null } }) {
  return (
    <>
      <Field label="Part" name="name" required defaultValue={value?.name} hint="HVAC air filter, water filter, batteries…" />
      <Field label="Size or SKU" name="spec" defaultValue={value?.spec ?? ""} />
      <div className="grid grid-cols-2 gap-4">
        <Field label="Spares on hand" name="spares_on_hand" type="number" min={0} inputMode="numeric" defaultValue={value?.spares_on_hand ?? ""} hint="Blank if nobody has counted." />
        <Field label="Replace every (months)" name="replace_every_months" type="number" min={1} max={240} inputMode="numeric" defaultValue={value?.replace_every_months ?? ""} />
      </div>
      <Field label="Where to buy (web address)" name="buy_url" inputMode="url" defaultValue={value?.buy_url ?? ""} />
    </>
  );
}

function AccountFields({ kinds, secrets, value }: {
  kinds: Option[]; secrets: boolean;
  value?: { kind_id: string; provider: string; account_holder: string | null; phone: string | null; website: string | null; notes: string | null; has_secrets: boolean };
}) {
  const boxes: [string, string][] = [["account_number", "Account number"], ["username", "Username"], ["password", "Password or PIN"], ["master_code", "Master or programming code"], ["security_answers", "Security questions and answers"]];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label="Kind" name="kind_id" options={kinds} defaultValue={value?.kind_id} required />
        <Field label="Provider" name="provider" required defaultValue={value?.provider} />
        <Field label="Account holder" name="account_holder" defaultValue={value?.account_holder ?? ""} />
        <Field label="Phone" name="phone" type="tel" defaultValue={value?.phone ?? ""} />
      </div>
      <Field label="Website" name="website" inputMode="url" defaultValue={value?.website ?? ""} />
      <Area label="Notes" name="notes" defaultValue={value?.notes} hint="Everyone on the team can read this. Put logins below." />
      {secrets && (
        <fieldset className="space-y-4 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-bold">Login and codes</legend>
          {value?.has_secrets && <p className="text-sm text-muted">Leave a box blank to keep what&apos;s saved. Tick Erase to clear it.</p>}
          {boxes.map(([name, label]) => (
            <div key={name}>
              <Field label={label} name={name} autoComplete="off" spellCheck={false} />
              {value?.has_secrets && <Check label={`Erase saved ${label.toLowerCase()}`} name={`clear_${name}`} />}
            </div>
          ))}
        </fieldset>
      )}
    </>
  );
}
