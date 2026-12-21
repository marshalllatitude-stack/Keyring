type Option = { id: string; label: string };

export function Field({ label, name, hint, ...input }: { label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input name={name} {...input} />
      {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function Area({ label, name, defaultValue, hint }: { label: string; name: string; defaultValue?: string | null; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea name={name} rows={3} defaultValue={defaultValue ?? ""} />
      {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function Pick({ label, name, options, defaultValue, required }: { label: string; name: string; options: Option[]; defaultValue?: string | null; required?: boolean }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select name={name} defaultValue={defaultValue ?? ""} required={required}>
        <option value="">{required ? "Choose…" : "Not set"}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Check({ label, name, defaultChecked }: { label: string; name: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-ink">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-5 w-5 accent-spruce" />
      {label}
    </label>
  );
}

export function PropertyHeaderFields({ types, value }: {
  types: Option[];
  value?: { name: string; type_id: string | null; status: string; address: string | null; city: string | null; state: string | null; postal_code: string | null };
}) {
  return (
    <>
      <Field label="Name" name="name" required defaultValue={value?.name} hint="The short name your team uses, like 208 or 1 Main." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick label="Type" name="type_id" options={types} defaultValue={value?.type_id} />
        <label className="field">
          <span>Status</span>
          <select name="status" defaultValue={value?.status ?? "active"}>
            <option value="onboarding">Onboarding</option>
            <option value="active">Active</option>
            <option value="former">Former</option>
          </select>
        </label>
      </div>
      <Field label="Street address" name="address" defaultValue={value?.address ?? ""} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1"><Field label="City" name="city" defaultValue={value?.city ?? ""} /></div>
        <Field label="State" name="state" defaultValue={value?.state ?? ""} />
        <Field label="ZIP" name="postal_code" inputMode="numeric" defaultValue={value?.postal_code ?? ""} />
      </div>
    </>
  );
}
