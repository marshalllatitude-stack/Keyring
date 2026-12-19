export default function Loading() {
  return (
    <main className="min-h-screen">
      <div className="h-16 bg-spruce" />
      <div className="mx-auto max-w-5xl px-5 py-8 space-y-4">
        <div className="h-8 w-64 rounded-lg bg-line animate-pulse" />
        <div className="h-40 rounded-2xl bg-white border border-line animate-pulse" />
      </div>
    </main>
  );
}
