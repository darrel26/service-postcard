"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { LANDING_EASE } from "@/lib/motion-presets";

export function LandingHero() {
  const prefersReduced = useReducedMotion();

  const itemMotion = (delay: number) =>
    prefersReduced
      ? {}
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.48, delay, ease: LANDING_EASE },
        };

  return (
    <div className="lg:col-span-5 space-y-6 text-center lg:text-left">
      <motion.p
        {...itemMotion(0)}
        className="font-serif text-base text-[#73563a]"
      >
        Postcard Studio
      </motion.p>

      <motion.h1
        {...itemMotion(0.06)}
        className="font-serif text-4xl sm:text-5xl lg:text-[3.5rem] tracking-[-0.025em] leading-[1.12] text-balance"
      >
        Send invitations that feel like real mail.
      </motion.h1>

      <motion.p
        {...itemMotion(0.12)}
        className="text-base text-[#5d4f43] leading-relaxed text-pretty max-w-md mx-auto lg:mx-0"
      >
        Compose keepsake postcards in curated Theme Worlds with wax-sealed
        envelopes, customizable stickers, music, ambient touches, and
        zero-signup guest RSVPs.
      </motion.p>

      <motion.div
        {...itemMotion(0.18)}
        className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-3"
      >
        <Link
          href="/create"
          className="group inline-flex items-center justify-center rounded-full bg-[#29221d] px-7 py-3.5 text-sm font-medium text-[#f7f3eb] shadow-xs transition-colors duration-200 hover:bg-[#3f342c] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
        >
          <span className="transition-transform duration-200 ease-out group-hover:-translate-y-[0.5px]">
            Open Postcard Studio
          </span>
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-6 py-3.5 text-sm font-medium text-[#29221d] transition-colors duration-200 hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
        >
          My Invitations
        </Link>
      </motion.div>

      <motion.p {...itemMotion(0.24)} className="text-xs text-[#6c5b4b]">
        Tap the wax seal to preview how your guests open a link.
      </motion.p>
    </div>
  );
}
