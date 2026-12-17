import Link from "next/link";

export default function PostcardNotFound() {
  return (
    <main className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex flex-col items-center justify-center px-6 py-20 text-center">
      <div className="max-w-md rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-8 shadow-sm space-y-4">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#8b6b4a]">
          Return to Sender · 404
        </p>
        <h1 className="font-serif text-3xl">Postcard not found</h1>
        <p className="text-sm text-[#6c5b4b] leading-relaxed">
          We checked every mailbag, but this postcard link doesn&apos;t exist or
          may have been mistyped.
        </p>
        <div className="pt-2">
          <Link
            href="/create"
            className="inline-flex items-center justify-center rounded-full bg-[#29221d] px-6 py-3 text-sm font-medium text-[#f7f3eb]"
          >
            Create a New Postcard
          </Link>
        </div>
      </div>
    </main>
  );
}
