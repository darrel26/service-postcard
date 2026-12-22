"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { getMoodSprings } from "@/lib/motion-presets";
import type { MotionMood } from "@/lib/themes";

interface FlippablePostcardProps {
  isFlipped: boolean;
  motionMood: MotionMood;
  front: ReactNode;
  back: ReactNode;
  className?: string;
}

export function FlippablePostcard({
  isFlipped,
  motionMood,
  front,
  back,
  className = "",
}: FlippablePostcardProps) {
  const prefersReduced = useReducedMotion();
  const springs = getMoodSprings(motionMood);

  if (prefersReduced) {
    return (
      <div
        className={`relative w-full ${className}`}
        data-reduced-motion="true"
      >
        <AnimatePresence mode="wait">
          {!isFlipped ? (
            <motion.div
              key="front"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              data-face="front"
            >
              {front}
            </motion.div>
          ) : (
            <motion.div
              key="back"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              data-face="back"
            >
              {back}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${className}`}
      style={{ perspective: 1200 }}
      data-reduced-motion="false"
    >
      <motion.div
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={springs.cardFlip}
        className="preserve-3d grid w-full"
        style={{ transformStyle: "preserve-3d" }}
      >
        <div
          className="backface-hidden col-start-1 row-start-1 w-full min-w-0"
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: "rotateY(0deg) translateZ(1px)",
            pointerEvents: isFlipped ? "none" : "auto",
          }}
          aria-hidden={isFlipped}
          inert={isFlipped ? true : undefined}
          data-face="front"
        >
          {front}
        </div>
        <div
          className="backface-hidden col-start-1 row-start-1 w-full min-w-0"
          style={{
            backfaceVisibility: "hidden",
            WebkitBackfaceVisibility: "hidden",
            transform: "rotateY(180deg) translateZ(1px)",
            pointerEvents: isFlipped ? "auto" : "none",
          }}
          aria-hidden={!isFlipped}
          inert={!isFlipped ? true : undefined}
          data-face="back"
        >
          {back}
        </div>
      </motion.div>
    </div>
  );
}
