"use client";
import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export type Result = { error?: string; goto?: string } | void;

// A button that opens a form: a centered dialog on a computer, a bottom sheet on a phone.
export function Sheet({ label, title, action, submit = "Save", look = "quiet", ariaLabel, children }: {
  label: string;
  title: string;
  action: (form: FormData) => Promise<Result>;
  submit?: string;
  look?: "quiet" | "gold" | "outline";
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string>();
  const [opened, setOpened] = useState(0); // remounts the form, so it always opens with saved values
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const heading = useId();

  // Handled here instead of <form action> because React clears the fields after an action, even a failed one.
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(undefined);
    start(async () => {
      try {
        const result = await action(form);
        if (result?.error) return setError(result.error);
        dialog.current?.close();
        if (result?.goto) router.push(result.goto);
      } catch {
        setError("That didn't save. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      <button type="button" aria-label={ariaLabel} className={`btn-${look}`}
        onClick={() => { setError(undefined); setOpened((n) => n + 1); setOpen(true); dialog.current?.showModal(); }}>
        {label}
      </button>
      <dialog ref={dialog} aria-labelledby={heading} className="sheet" onClose={() => setOpen(false)}>
        {open && (
          <form key={opened} onSubmit={onSubmit} className="space-y-4" autoComplete="off">
            <h2 id={heading} className="text-lg font-bold text-ink">{title}</h2>
            {children}
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-quiet" onClick={() => dialog.current?.close()}>Cancel</button>
              <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : submit}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

// Asks once, in place, before removing anything.
export function RemoveButton({ label = "Remove", name, action }: { label?: string; name: string; action: () => Promise<Result> }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!asking) {
    return <button type="button" className="btn-danger" aria-label={`${label} ${name}`} onClick={() => setAsking(true)}>{label}</button>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-sm" role="group" aria-label={`${label} ${name}?`}>
      <span className={error ? "text-red-700" : "text-ink"}>{error ?? `${label} ${name}?`}</span>
      {!error && (
        <button type="button" className="btn-danger" disabled={pending} onClick={() => start(async () => {
          try {
            const result = await action();
            if (result?.error) return setError(result.error);
            if (result?.goto) return router.push(result.goto);
            setAsking(false);
          } catch {
            setError("That didn't work. Try again.");
          }
        })}>{pending ? "Working…" : "Yes"}</button>
      )}
      <button type="button" className="btn-quiet" onClick={() => { setAsking(false); setError(undefined); }}>{error ? "OK" : "No"}</button>
    </span>
  );
}
