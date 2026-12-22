"use client";

import { useState, type MouseEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  getEnvelopeChoreography,
  getMoodSprings,
} from "@/lib/motion-presets";
import {
  getAccessibleInk,
  type EnvelopeConfig,
  type MotionMood,
} from "@/lib/themes";

interface WaxSealProps {
  envelope: EnvelopeConfig;
  motionMood: MotionMood;
  label?: string;
  glowColor?: string;
  breathScale?: number;
  className?: string;
  onBreak: () => void;
}

// Organic hand-poured wax perimeter (slightly irregular medallion contour)
const WAX_PUDDLE_PATH =
  "M50 3.2 C61.5 2.5, 73.2 7.1, 82.4 15.1 C90.8 22.5, 96.4 33.4, 96.9 45.2 C97.5 57.6, 93.4 70.1, 85.1 79.6 C77.1 88.7, 65.5 95.3, 53.1 96.6 C40.4 97.9, 27.1 94.1, 17.6 85.7 C8.2 77.3, 2.8 64.9, 3.1 52.1 C3.4 39.2, 8.7 26.8, 17.8 17.5 C26.6 8.5, 38.2 3.9, 50 3.2 Z";

export function WaxSeal({
  envelope,
  motionMood,
  label = "Open",
  glowColor,
  breathScale = 1.024,
  className = "",
  onBreak,
}: WaxSealProps) {
  const prefersReduced = useReducedMotion();
  const [hovered, setHovered] = useState(false);
  const springs = getMoodSprings(motionMood);
  const choreography = getEnvelopeChoreography(motionMood);

  const focusOutlineColor = getAccessibleInk(
    envelope.bodyBg,
    "#fcf9f2",
    "#29221d"
  );
  const isLightWax =
    getAccessibleInk(envelope.sealBg, "#ffffff", "#000000") === "#000000";

  const topHighlight = isLightWax
    ? "rgba(255, 255, 255, 0.52)"
    : "rgba(255, 248, 238, 0.34)";
  const rimShadow = isLightWax
    ? "rgba(41, 28, 16, 0.34)"
    : "rgba(0, 0, 0, 0.42)";

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    onBreak();
  }

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      aria-label="Break wax seal and open envelope"
      exit={
        prefersReduced
          ? undefined
          : {
              scale: choreography.sealBreak.scale,
              rotate: choreography.sealBreak.rotate,
              y: choreography.sealBreak.y,
              opacity: choreography.sealBreak.opacity,
              transition: {
                duration: choreography.sealBreak.duration,
                ease: [0.22, 1, 0.36, 1],
              },
            }
      }
      className={`group relative z-20 flex h-16 w-16 sm:h-20 sm:w-20 cursor-pointer touch-manipulation items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 ${className}`}
      style={{
        outlineColor: focusOutlineColor,
      }}
    >
      {/* Subtle living candlelit / ambient halo behind the wax seal (blooms on arrival & hover, zero idle GPU loop) */}
      {!prefersReduced && glowColor && (
        <motion.span
          aria-hidden="true"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={
            hovered
              ? { scale: Math.max(1.22, breathScale * 1.18), opacity: 0.44 }
              : { scale: 1, opacity: 0.24 }
          }
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute -inset-2 rounded-full blur-md"
          style={{
            background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Inner visual medallion carries hover lift & tap press so hit-target never shifts */}
      <motion.span
        animate={
          prefersReduced
            ? undefined
            : hovered
              ? {
                  scale: 1.055,
                  y: -2,
                  rotate: motionMood === "playful" ? -3 : 0,
                }
              : { scale: 1, y: 0, rotate: 0 }
        }
        whileTap={prefersReduced ? undefined : { scale: 0.92, y: 1 }}
        transition={springs.waxPop}
        className="relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center"
        style={{ color: envelope.sealText }}
      >
        {/* Poured-wax organic outer silhouette with contact & ambient shadow */}
        <svg
          viewBox="0 0 100 100"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          style={{
            filter: hovered
              ? "drop-shadow(0 12px 18px rgba(0,0,0,0.30)) drop-shadow(0 3px 5px rgba(0,0,0,0.20))"
              : "drop-shadow(0 8px 14px rgba(0,0,0,0.26)) drop-shadow(0 2px 4px rgba(0,0,0,0.18))",
            transition: "filter 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <path d={WAX_PUDDLE_PATH} fill={envelope.sealBg} />
          {/* Raised outer wax lip bevel */}
          <path
            d={WAX_PUDDLE_PATH}
            fill="none"
            stroke={topHighlight}
            strokeWidth="2.2"
            strokeOpacity="0.65"
            transform="translate(-0.7, -0.7) scale(0.985)"
            style={{ transformOrigin: "50px 50px" }}
          />
          <path
            d={WAX_PUDDLE_PATH}
            fill="none"
            stroke={rimShadow}
            strokeWidth="2.8"
            strokeOpacity="0.55"
            transform="translate(0.9, 1.1) scale(0.985)"
            style={{ transformOrigin: "50px 50px" }}
          />
        </svg>

        {/* Pressed inner medallion disc with inset specular & underside shadow */}
        <span
          className="relative z-10 flex h-12 w-12 sm:h-[60px] sm:w-[60px] items-center justify-center overflow-hidden rounded-full"
          style={{
            backgroundColor: envelope.sealBg,
            boxShadow: `inset 0 2px 5px ${rimShadow}, inset 0 -2px 4px ${topHighlight}, 0 1px 2px ${topHighlight}`,
          }}
        >
          {/* Engraved double hairline ring */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-full border border-current/40"
          />

          {/* Subtle specular sheen sweep on hover */}
          {!prefersReduced && (
            <motion.span
              aria-hidden="true"
              initial={false}
              animate={
                hovered
                  ? { x: ["-130%", "140%"], opacity: [0, 0.55, 0] }
                  : { x: "-130%", opacity: 0 }
              }
              transition={{
                duration: choreography.sheenDuration,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="pointer-events-none absolute inset-y-0 -left-4 w-8 -skew-x-20"
              style={{
                background:
                  "linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)",
              }}
            />
          )}

          {/* Embossed emblem or label */}
          <span
            className="relative z-10 flex flex-col items-center justify-center text-[11px] font-serif uppercase tracking-[0.16em] select-none"
            style={{
              textShadow: isLightWax
                ? "0 1px 0 rgba(255,255,255,0.35)"
                : "0 1px 1px rgba(0,0,0,0.45)",
            }}
          >
            {envelope.waxSealIconUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={envelope.waxSealIconUrl}
                alt="Wax seal emblem"
                className="h-7 w-7 sm:h-9 sm:w-9 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.28)]"
              />
            ) : (
              label
            )}
          </span>
        </span>
      </motion.span>
    </motion.button>
  );
}
