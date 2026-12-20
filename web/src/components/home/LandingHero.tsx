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
    <div className="space-y-3.5 lg:space-y-6 text-center lg:text-left">
      <motion.h1
        {...itemMotion(0)}
        className="font-serif text-[30px] sm:text-5xl lg:text-[3.5rem] tracking-[-0.025em] leading-[1.15] lg:leading-[1.12] text-balance"
      >
        Send invitations that feel like real mail.
      </motion.h1>

      <motion.p
        {...itemMotion(0.08)}
        className="text-[14.5px] lg:text-base text-body-ink leading-relaxed text-pretty max-w-md mx-auto lg:mx-0"
      >
        Compose keepsake postcards in curated Theme Worlds with wax-sealed
        envelopes, customizable stickers, music, ambient touches, and
        zero-signup guest RSVPs.
      </motion.p>

      <motion.div
        {...itemMotion(0.16)}
        className="pt-1 lg:pt-2 flex flex-col lg:flex-row lg:flex-wrap items-center justify-center lg:justify-start gap-2.5 lg:gap-5"
      >
        <Link
          href="/create"
          className="group inline-flex w-full lg:w-auto min-h-11 items-center justify-center rounded-full bg-espresso px-7 py-3.5 text-sm font-medium text-parchment shadow-xs transition-colors duration-200 hover:bg-espresso-hover active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          <span className="transition-transform duration-200 ease-out group-hover:-translate-y-[0.5px]">
            Open Postcard Studio
          </span>
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-brass-ink underline underline-offset-4 transition-colors hover:text-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
        >
          My Invitations
        </Link>
      </motion.div>

      <motion.p
        {...itemMotion(0.22)}
        className="border-t border-[#ece3d5] pt-3 lg:border-t-0 lg:pt-0 text-xs lg:text-[13px] text-umber"
      >
        Tap the wax seal to preview how your guests open a link.
      </motion.p>
    </div>
  );
}
