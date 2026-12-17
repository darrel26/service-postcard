import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#f7f3eb] text-[#29221d] flex flex-col items-center justify-center px-6 py-20">
      <div className="max-w-2xl text-center space-y-6">
        <p className="text-xs uppercase tracking-[0.28em] text-[#8b6b4a] font-medium">
          Zero-Signup Tactile Stationery
        </p>
        <h1 className="text-4xl sm:text-6xl font-serif tracking-tight leading-tight">
          Send invitations that feel like real mail.
        </h1>
        <p className="text-base sm:text-lg text-[#5d4f43] leading-relaxed max-w-xl mx-auto">
          Compose a keepsake postcard with wax seals, vintage stamps, and
          personal or group RSVPs. Share a link or QR code in seconds.
        </p>
        <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/create"
            className="inline-flex items-center justify-center rounded-full bg-[#29221d] px-7 py-3.5 text-sm font-medium text-[#f7f3eb] shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            Open Postcard Studio
          </Link>
        </div>
      </div>
    </main>
  );
}
