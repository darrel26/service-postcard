"use client";

import { motion, useReducedMotion } from "motion/react";
import { getMoodSprings } from "@/lib/motion-presets";
import {
  getAccessibleInk,
  type EnvelopeConfig,
  type MotionMood,
} from "@/lib/themes";

interface WaxSealProps {
  envelope: EnvelopeConfig;
  motionMood: MotionMood;
  label?: string;
  onBreak: () => void;
}

export function WaxSeal({
  envelope,
  motionMood,
  label = "Open",
  onBreak,
}: WaxSealProps) {
  const prefersReduced = useReducedMotion();
  const springs = getMoodSprings(motionMood);
  const focusOutlineColor = getAccessibleInk(
    envelope.bodyBg,
    "#fcf9f2",
    "#29221d"
  );

  return (
    <motion.button
      type="button"
      onClick={onBreak}
      aria-label="Break wax seal and open envelope"
      whileHover={prefersReduced ? undefined : { scale: 1.06 }}
      whileTap={prefersReduced ? undefined : { scale: 0.92 }}
      exit={
        prefersReduced
          ? { opacity: 0, transition: { duration: 0.2 } }
          : {
              scale: [1, 1.12, 0.4],
              opacity: [1, 1, 0],
              transition: { duration: 0.28 },
            }
      }
      transition={springs.waxPop}
      className="relative z-20 flex h-20 w-20 cursor-pointer items-center justify-center rounded-full shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4"
      style={{
        backgroundColor: envelope.sealBg,
        color: envelope.sealText,
        outlineColor: focusOutlineColor,
        boxShadow:
          "inset 0 2px 6px rgba(255,255,255,0.28), inset 0 -4px 8px rgba(0,0,0,0.28), 0 8px 20px rgba(0,0,0,0.24)",
      }}
    >
      <span className="flex h-14 w-14 flex-col items-center justify-center overflow-hidden rounded-full border border-current/35 text-[11px] font-serif uppercase tracking-[0.18em]">
        {envelope.waxSealIconUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={envelope.waxSealIconUrl}
            alt="Wax seal emblem"
            className="h-9 w-9 object-contain"
          />
        ) : (
          label
        )}
      </span>
    </motion.button>
  );
}
