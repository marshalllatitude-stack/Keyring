import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="card max-w-sm space-y-3">
        <h1 className="text-lg font-bold">Property not found</h1>
        <p className="text-sm text-muted">It may have been deleted, or it belongs to another company.</p>
        <Link href="/properties" className="btn-primary inline-block">All properties</Link>
      </div>
    </main>
  );
}
