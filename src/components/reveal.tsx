"use client";
import { useState, useTransition } from "react";

// Secret values are fetched only when someone taps Show, and are gone when they hide them or leave the page.
export function AccessList({ items, load }: {
  items: { id: string; kind: string; notes: string | null; hasValue: boolean; controls: React.ReactNode }[];
  load: () => Promise<{ error?: string; values?: Record<string, string> }>;
}) {
  const [values, setValues] = useState<Record<string, string>>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const any = items.some((i) => i.hasValue);
  return (
    <div>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-3 py-2">
            <div className="min-w-32 flex-1">
              <p className="text-sm text-muted">{item.kind}</p>
              {item.notes && <p className="text-sm text-ink">{item.notes}</p>}
            </div>
            {item.hasValue
              ? <span className={`break-all font-bold ${values ? "select-all" : "tracking-widest"}`} aria-label={values ? undefined : "Hidden"}>{values ? values[item.id] ?? "" : "••••"}</span>
              : <span className="text-sm font-bold text-warn">Missing</span>}
            {item.controls}
          </li>
        ))}
      </ul>
      {any && (
        <button type="button" className="btn-outline mt-3" disabled={pending} aria-pressed={!!values}
          onClick={() => values ? setValues(undefined) : start(async () => {
            const result = await load().catch(() => ({ error: "Couldn't load the codes. Try again.", values: undefined }));
            setError(result.error); setValues(result.values);
          })}>
          {pending ? "Loading…" : values ? "Hide codes" : "Show codes"}
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {any && <p className="mt-2 text-xs text-muted">Every time codes are shown, it&apos;s logged with your name.</p>}
    </div>
  );
}

const labels: [string, string][] = [
  ["account_number", "Account number"], ["username", "Username"], ["password", "Password"],
  ["master_code", "Master or programming code"], ["security_answers", "Security questions and answers"],
];

export function AccountDetails({ provider, load }: {
  provider: string;
  load: () => Promise<{ error?: string; values?: Record<string, string | null> }>;
}) {
  const [values, setValues] = useState<Record<string, string | null>>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div>
      {values && (
        <dl className="my-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {labels.filter(([key]) => values[key]).map(([key, label]) => (
            <div key={key} className="contents"><dt className="text-muted">{label}</dt><dd className="select-all break-all font-semibold whitespace-pre-wrap">{values[key]}</dd></div>
          ))}
        </dl>
      )}
      <button type="button" className="btn-outline" disabled={pending} aria-pressed={!!values}
        aria-label={`${values ? "Hide" : "Show"} account details for ${provider}`}
        onClick={() => values ? setValues(undefined) : start(async () => {
          const result = await load().catch(() => ({ error: "Couldn't load the details. Try again.", values: undefined }));
          setError(result.error); setValues(result.values);
        })}>
        {pending ? "Loading…" : values ? "Hide details" : "Show account details"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
