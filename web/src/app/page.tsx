import { LandingHero } from "@/components/home/LandingHero";
import { LandingShowcase } from "@/components/home/LandingShowcase";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-[#f7f3eb] text-[#29221d] flex items-center px-4 sm:px-6 py-12 lg:py-16">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <LandingHero />

        <div className="lg:col-span-7">
          <LandingShowcase />
        </div>
      </div>
    </main>
  );
}
