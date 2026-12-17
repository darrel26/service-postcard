"use client";

import { motion, useReducedMotion } from "motion/react";
import { getMoodSprings } from "@/lib/motion-presets";
import { ACCENT_TOKENS, type AccentId, type MotionMood } from "@/lib/themes";

interface AccentStickerProps {
  accentId: AccentId;
  motionMood: MotionMood;
  className?: string;
}

export function AccentSticker({
  accentId,
  motionMood,
  className = "",
}: AccentStickerProps) {
  const prefersReduced = useReducedMotion();
  const token = ACCENT_TOKENS[accentId];
  const springs = getMoodSprings(motionMood);
  const tilt = token.tiltDeg;

  const isCircle =
    accentId === "postmark-circle" ||
    accentId === "wax-seal-rose" ||
    accentId === "wax-seal-gold";

  const isTape = accentId === "washi-tape";

  return (
    <motion.div
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { scale: 1.35, opacity: 0, rotate: tilt - 6 }
      }
      animate={
        prefersReduced
          ? { opacity: 1 }
          : { scale: 1, opacity: 1, rotate: tilt }
      }
      transition={
        prefersReduced ? { duration: 0.2 } : springs.stampThud
      }
      className={`inline-flex select-none items-center justify-center font-mono text-[10px] font-semibold uppercase tracking-[0.16em] shadow-xs ${
        isCircle
          ? "h-12 w-12 rounded-full border-2 border-dashed text-center leading-tight"
          : isTape
            ? "rounded-xs border px-3 py-1 opacity-90"
            : "rounded-sm border-2 px-2.5 py-1.5"
      } ${className}`}
      style={{
        backgroundColor: token.bgColor,
        color: token.textColor,
        borderColor: token.borderColor,
      }}
    >
      {token.badgeText}
    </motion.div>
  );
}
