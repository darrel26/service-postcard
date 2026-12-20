import Link from "next/link";
import { LandingShowcase } from "@/components/home/LandingShowcase";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex items-center px-6 py-12 lg:py-16">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5 space-y-6 text-center lg:text-left">
          <p className="font-serif text-base text-[#8b6b4a]">Postcard Studio</p>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] tracking-[-0.025em] leading-[1.12] text-balance">
            Send invitations that feel like real mail.
          </h1>
          <p className="text-base text-[#5d4f43] leading-relaxed max-w-md mx-auto lg:mx-0">
            Compose keepsake postcards in curated Theme Worlds with wax-sealed
            envelopes, customizable stickers, music, ambient touches, and
            zero-signup guest RSVPs.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-3">
            <Link
              href="/create"
              className="inline-flex items-center justify-center rounded-full bg-[#29221d] px-7 py-3.5 text-sm font-medium text-[#f7f3eb] shadow-xs transition-transform hover:bg-[#3f342c] hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
            >
              Open Postcard Studio
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-6 py-3.5 text-sm font-medium text-[#29221d] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
            >
              My Invitations
            </Link>
          </div>
          <p className="text-xs text-[#6c5b4b]">
            Tap the wax seal to preview how your guests open a link.
          </p>
        </div>

        <div className="lg:col-span-7">
          <LandingShowcase />
        </div>
      </div>
    </main>
  );
}
