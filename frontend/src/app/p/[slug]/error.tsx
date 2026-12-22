"use client";

import Link from "next/link";
import { RotateCw } from "lucide-react";

export default function PostcardRevealError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-[#f7f3eb] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-[#29221d]">
      <div className="w-full max-w-md rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] p-6 sm:p-8 text-center shadow-xs">
        <p className="text-xs uppercase tracking-[0.22em] text-[#73563a]">
          Delivery Interrupted
        </p>
        <h1 className="mt-2 font-serif text-3xl text-[#29221d] text-balance">
          We couldn&apos;t open this postcard right now
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#6c5b4b] text-pretty">
          A temporary connection hiccup kept this mailbag from arriving. Try
          opening it again in a moment.
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#29221d] px-6 py-2.5 text-sm font-medium text-[#fcf9f2] transition-colors hover:bg-[#3f342c] active:scale-[0.98] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-5 py-2.5 text-sm font-medium text-[#29221d] transition-colors hover:bg-[#f2ebe0] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
          >
            Go to Postcard Studio
          </Link>
        </div>
      </div>
    </main>
  );
}
