"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="card max-w-sm space-y-3">
        <h1 className="text-lg font-bold">This page didn&apos;t load</h1>
        <p className="text-sm text-muted">Nothing you saved was lost. Try again in a moment.</p>
        <button className="btn-primary" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
