import { LandingHero } from "@/components/home/LandingHero";
import { LandingShowcase } from "@/components/home/LandingShowcase";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-parchment text-espresso flex items-start lg:items-center px-4 sm:px-6 pt-5 pb-9 lg:py-16">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-5 lg:grid-cols-12 lg:gap-12">
        <div className="order-1 lg:order-2 lg:col-span-7">
          <LandingShowcase />
        </div>

        <div className="landing-hero-unveil order-2 lg:order-1 lg:col-span-5 rounded-2xl border border-[#dfd4c1] bg-[#fcf9f2] px-5 py-5.5 shadow-xs lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          <LandingHero />
        </div>
      </div>
    </main>
  );
}
