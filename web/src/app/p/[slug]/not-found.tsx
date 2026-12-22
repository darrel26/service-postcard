import Link from "next/link";

export default function PostcardNotFound() {
  return (
    <main className="min-h-dvh overflow-x-clip bg-[#f7f3eb] text-[#29221d] flex flex-col items-center justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center">
      <div className="w-full max-w-md rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 sm:p-8 shadow-xs space-y-4">
        <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#73563a]">
          Return to Sender · 404
        </p>
        <h1 className="font-serif text-3xl text-balance">Postcard not found</h1>
        <p className="text-sm text-[#6c5b4b] leading-relaxed text-pretty">
          We checked every mailbag, but this postcard link doesn&apos;t exist or
          may have been mistyped.
        </p>
        <div className="pt-2">
          <Link
            href="/create"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#29221d] px-6 py-3 text-sm font-medium text-[#f7f3eb] transition-colors hover:bg-[#3f342c] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
          >
            Create a New Postcard
          </Link>
        </div>
      </div>
    </main>
  );
}
