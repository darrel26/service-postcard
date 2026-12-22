"use client";

import { motion, useReducedMotion } from "motion/react";

interface PostmarkStampProps {
  /** Top arc or primary stamp word, e.g. "POSTMARKED" or "SEALED". */
  label: string;
  /** Center highlight word, e.g. "RECEIVED", "ACCEPTED", or short date. */
  sublabel: string;
  /** Ink color (defaults to Brass Ochre / Sealing Wax depending on context). */
  color?: string;
  /** Optional compact variant for inline header placement. */
  compact?: boolean;
}

function getShortPostalDate(): string {
  try {
    return new Date()
      .toLocaleDateString("en-US", { month: "short", day: "numeric" })
      .toUpperCase();
  } catch {
    return "TODAY";
  }
}

/**
 * Authored letterpress postal cancellation stamp for meaningful milestones
 * (RSVP received, postcard sealed & published). Uses a single tactile stamp-down
 * spring that settles immediately when reduced motion is preferred.
 */
export function PostmarkStamp({
  label,
  sublabel,
  color = "#a8382b",
  compact = false,
}: PostmarkStampProps) {
  const prefersReduced = useReducedMotion();
  const dateText = getShortPostalDate();

  return (
    <motion.div
      aria-hidden="true"
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, scale: 1.32, rotate: -14 }
      }
      animate={
        prefersReduced
          ? { opacity: 1 }
          : { opacity: 1, scale: 1, rotate: -6 }
      }
      transition={
        prefersReduced
          ? { duration: 0.16 }
          : { type: "spring", stiffness: 360, damping: 24, mass: 0.9 }
      }
      className={`relative inline-flex select-none items-center ${
        compact ? "gap-1.5" : "gap-2.5"
      }`}
      style={{ color }}
    >
      {/* Circular double-ring postmark seal */}
      <div
        className={`relative flex flex-col items-center justify-center rounded-full border-2 text-center font-mono uppercase ${
          compact ? "h-14 w-14" : "h-[72px] w-[72px]"
        }`}
        style={{ borderColor: color }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-full border opacity-45"
          style={{ borderColor: color }}
        />
        <span
          className={`relative z-10 max-w-[78%] truncate leading-none tracking-[0.1em] opacity-80 ${
            compact ? "text-[6.5px]" : "text-[7px]"
          }`}
        >
          {label}
        </span>
        <span
          className={`relative z-10 my-0.5 max-w-[88%] truncate border-y px-1 py-0.5 font-semibold leading-none tracking-[0.08em] ${
            compact ? "text-[8px]" : "text-[9.5px]"
          }`}
          style={{ borderColor: color }}
        >
          {sublabel}
        </span>
        <span
          className={`relative z-10 max-w-[74%] truncate leading-none tracking-[0.1em] opacity-75 ${
            compact ? "text-[6.5px]" : "text-[7px]"
          }`}
        >
          {dateText}
        </span>
      </div>

      {/* Wavy postal cancellation lines */}
      <svg
        viewBox="0 0 44 28"
        fill="none"
        className={compact ? "h-5 w-8 opacity-65" : "h-7 w-11 opacity-65"}
      >
        <path
          d="M2 5 Q8 2 14 5 T26 5 T38 5 T42 5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M2 11 Q8 8 14 11 T26 11 T38 11 T42 11"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M2 17 Q8 14 14 17 T26 17 T38 17 T42 17"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M2 23 Q8 20 14 23 T26 23 T38 23 T42 23"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </motion.div>
  );
}
