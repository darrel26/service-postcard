"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { getMoodSprings } from "@/lib/motion-presets";
import { getAccessibleInk, type EnvelopeConfig, type MotionMood } from "@/lib/themes";
import { WaxSeal } from "./WaxSeal";

interface EnvelopeSceneProps {
  envelope: EnvelopeConfig;
  motionMood: MotionMood;
  recipientLabel?: string;
  senderLabel?: string;
  isUnsealed: boolean;
  onUnseal: () => void;
  children: ReactNode;
}

export function EnvelopeScene({
  envelope,
  motionMood,
  recipientLabel,
  senderLabel,
  isUnsealed,
  onUnseal,
  children,
}: EnvelopeSceneProps) {
  const prefersReduced = useReducedMotion();
  const springs = getMoodSprings(motionMood);
  const bodyInk = getAccessibleInk(envelope.bodyBg, "#fcf9f2", "#29221d");
  const flapInk = getAccessibleInk(envelope.flapBg, "#fcf9f2", "#29221d");

  if (prefersReduced) {
    return (
      <div className="w-full" data-reduced-motion="true">
        <AnimatePresence mode="wait">
          {!isUnsealed ? (
            <motion.div
              key="sealed-envelope"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mx-auto flex min-h-[320px] w-full max-w-xl flex-col items-center justify-between rounded-xl border p-8 shadow-md"
              style={{
                backgroundColor: envelope.bodyBg,
                borderColor: envelope.borderColor,
                color: bodyInk,
              }}
            >
              <div className="text-center space-y-1">
                <p className="text-xs uppercase tracking-[0.22em] opacity-85">
                  {senderLabel ? `From ${senderLabel}` : "A Postcard For You"}
                </p>
                {recipientLabel && (
                  <p className="font-serif text-2xl">{recipientLabel}</p>
                )}
              </div>
              <WaxSeal
                envelope={envelope}
                motionMood={motionMood}
                onBreak={onUnseal}
              />
              <p className="text-xs opacity-85">Tap the seal to open</p>
            </motion.div>
          ) : (
            <motion.div
              key="revealed-postcard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="w-full"
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div
      className="relative mx-auto w-full max-w-2xl"
      data-reduced-motion="false"
    >
      {/* Sealed envelope backing that softly recedes once opened */}
      <motion.div
        initial={{ y: 24, rotate: -2, opacity: 0 }}
        animate={
          isUnsealed
            ? { opacity: 0.28, y: 36, scale: 0.94, rotate: 0 }
            : { opacity: 1, y: 0, scale: 1, rotate: 0 }
        }
        transition={springs.paperSettle}
        className={`relative mx-auto w-full max-w-xl overflow-hidden rounded-xl border shadow-xl ${
          isUnsealed ? "pointer-events-none" : ""
        }`}
        style={{
          backgroundColor: envelope.bodyBg,
          borderColor: envelope.borderColor,
          color: bodyInk,
          perspective: 1200,
          minHeight: isUnsealed ? 160 : 340,
        }}
      >
        {envelope.stripeBorder && (
          <div
            aria-hidden="true"
            className="h-2.5 w-full"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, #b84035 0 12px, #f8f4ea 12px 20px, #264f73 20px 32px, #f8f4ea 32px 40px)",
            }}
          />
        )}

        {/* Envelope Liner visible inside the pocket when the flap hinges open */}
        {envelope.linerImageUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-cover bg-center opacity-70"
            style={{
              backgroundImage: `url("${envelope.linerImageUrl}")`,
            }}
          />
        )}

        {/* Top Flap Hinge */}
        <motion.div
          animate={{ rotateX: isUnsealed ? -180 : 0 }}
          transition={springs.envelopeFlap}
          style={{
            transformOrigin: "top",
            backgroundColor: envelope.flapBg,
            color: flapInk,
            borderBottom: `1px solid ${envelope.borderColor}`,
          }}
          className="relative z-10 flex h-36 w-full flex-col items-center justify-center px-6 text-center shadow-xs"
        >
          <p className="text-[11px] uppercase tracking-[0.24em] opacity-85">
            {senderLabel ? `From ${senderLabel}` : "Sealed Stationery"}
          </p>
          {recipientLabel && (
            <p className="mt-1 font-serif text-2xl">For {recipientLabel}</p>
          )}
        </motion.div>

        {/* Center Wax Seal */}
        {!isUnsealed && (
          <div className="relative z-10 flex flex-col items-center justify-center py-10">
            <AnimatePresence>
              {!isUnsealed && (
                <WaxSeal
                  envelope={envelope}
                  motionMood={motionMood}
                  onBreak={onUnseal}
                />
              )}
            </AnimatePresence>
            <p className="mt-4 text-xs tracking-wide opacity-85">
              Tap the wax seal to unseal
            </p>
          </div>
        )}
      </motion.div>

      {/* Postcard emergence with +160ms follow-through */}
      <AnimatePresence>
        {isUnsealed && (
          <motion.div
            key="emerged-card"
            initial={{ y: 48, scale: 0.94, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            transition={{
              ...springs.paperSettle,
              delay: 0.16,
            }}
            className="relative z-20 -mt-32 w-full"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
