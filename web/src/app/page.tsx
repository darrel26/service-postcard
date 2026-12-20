import { LandingHero } from "@/components/home/LandingHero";
import { LandingShowcase } from "@/components/home/LandingShowcase";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-parchment text-espresso flex items-center px-4 sm:px-6 py-10 lg:py-16">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="order-1 lg:order-2 lg:col-span-7">
          <LandingShowcase />
        </div>

        <div className="order-2 lg:order-1 lg:col-span-5">
          <LandingHero />
        </div>
      </div>
    </main>
  );
}
