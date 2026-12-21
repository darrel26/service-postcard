"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RotateCcw, RotateCw } from "lucide-react";
import type { PostcardContent } from "@/lib/api";
import { LANDING_EASE } from "@/lib/motion-presets";
import {
  DEFAULT_FONTS,
  FALLBACK_SNAPSHOT,
  getAccessibleInk,
  type PostcardThemeSnapshot,
} from "@/lib/themes";
import { AmbientLayer } from "@/components/stationery/AmbientLayer";
import { EnvelopeScene } from "@/components/stationery/EnvelopeScene";
import { FlippablePostcard } from "@/components/stationery/FlippablePostcard";
import {
  PostcardBackFace,
  PostcardFrontFace,
} from "@/components/stationery/PostcardCardFaces";

const SAMPLE_CONTENT: PostcardContent = {
  title: "Candlelit Supper at Ours",
  message:
    "Bring a favorite bottle and an appetite. We'll have warm sourdough out of the oven, olive oil cake, and records spinning on the patio.",
  senderName: "Elena",
  recipientName: "Maya",
  eventDate: "Saturday · 7:30 PM",
  location: "42 Orchard Terrace",
};

const SAMPLE_WORLDS: {
  id: string;
  label: string;
  snapshot: PostcardThemeSnapshot;
}[] = [
  {
    id: "vintage-air-mail",
    label: "Vintage Air Mail",
    snapshot: {
      ...FALLBACK_SNAPSHOT,
      themeWorldSlug: "vintage-air-mail",
      themeWorldName: "Vintage Air Mail",
      motionMood: "crisp",
    },
  },
  {
    id: "midnight-velvet",
    label: "Midnight Velvet",
    snapshot: {
      version: 2,
      themeWorldSlug: "midnight-velvet",
      themeWorldName: "Midnight Velvet",
      surface: {
        deskBg: "#151722",
        cardBg: "#1f2233",
        cardBorder: "#453d56",
        textPrimary: "#f7efe0",
        textMuted: "#c3b7a6",
        accentColor: "#d9a95c",
        isDark: true,
      },
      envelope: {
        bodyBg: "#25293f",
        flapBg: "#1d2033",
        borderColor: "#5b4f6e",
        sealBg: "#c99643",
        sealText: "#1b1610",
        stripeBorder: false,
      },
      layoutConfig: {
        frameShape: "arch",
        innerBorder: "double",
        photoPlacement: "center",
      },
      font: DEFAULT_FONTS[0],
      labels: {
        airMail: "SOIRÉE",
        correspondence: "INVITATION",
        stampLabel: "RSVP",
        frontBadge: "EVENING",
      },
      ambientEffect: {
        kind: "soft-glow",
        color: "#d9a95c",
        intensity: 0.16,
      },
      audio: { kind: "none" },
      motionMood: "gentle",
      placedStickers: [],
    },
  },
  {
    id: "botanical-cotton",
    label: "Botanical Cotton",
    snapshot: {
      version: 2,
      themeWorldSlug: "botanical-cotton",
      themeWorldName: "Botanical Cotton",
      surface: {
        deskBg: "#e6ece4",
        cardBg: "#fafbf8",
        cardBorder: "#c4d1bf",
        textPrimary: "#223026",
        textMuted: "#566a5c",
        accentColor: "#486b4e",
        isDark: false,
      },
      envelope: {
        bodyBg: "#d5e0d1",
        flapBg: "#c5d3bf",
        borderColor: "#a3b69c",
        sealBg: "#486b4e",
        sealText: "#f7faf6",
        stripeBorder: false,
      },
      layoutConfig: {
        frameShape: "editorial",
        innerBorder: "double",
        photoPlacement: "center",
      },
      font: DEFAULT_FONTS[1],
      labels: {
        airMail: "GARDEN POST",
        correspondence: "POST CARD",
        stampLabel: "BOTANICAL",
        frontBadge: "KEEPSAKE",
      },
      ambientEffect: {
        kind: "soft-glow",
        color: "#7a9e7e",
        intensity: 0.14,
      },
      audio: { kind: "none" },
      motionMood: "playful",
      placedStickers: [],
    },
  },
];

export function LandingShowcase() {
  const prefersReduced = useReducedMotion();
  const [worldIndex, setWorldIndex] = useState(0);
  const [isUnsealed, setIsUnsealed] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);

  const activeWorld = SAMPLE_WORLDS[worldIndex];
  const { snapshot } = activeWorld;
  const { surface, envelope } = snapshot;
  const deskInk = getAccessibleInk(surface.deskBg, "#fcf9f2", "#29221d");

  function handleSelectWorld(index: number) {
    setWorldIndex(index);
  }

  function handleReseal() {
    setIsFlipped(false);
    setIsUnsealed(false);
  }

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.1, ease: LANDING_EASE }}
      className="space-y-3"
    >
      {/* Compact 3-world switcher in Letterpress Desk chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Preview Theme World"
          className="inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-full border border-[#dfd4c1] bg-[#fcf9f2] p-[3px] shadow-2xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {SAMPLE_WORLDS.map((world, index) => {
            const active = index === worldIndex;
            return (
              <button
                key={world.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectWorld(index)}
                className={`relative inline-flex cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-2.5 py-2 text-[11px] leading-tight font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a] ${
                  active
                    ? "text-[#f7f3eb]"
                    : "text-[#5d4f43] hover:text-[#29221d]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="landing-world-pill"
                    transition={
                      prefersReduced
                        ? { duration: 0.15 }
                        : { type: "spring", stiffness: 380, damping: 30 }
                    }
                    className="absolute inset-0 rounded-full bg-[#29221d]"
                  />
                )}
                <span className="relative z-10">{world.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence>
          {isUnsealed && (
            <motion.button
              key="reseal-btn"
              type="button"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
              transition={{ duration: 0.22, ease: LANDING_EASE }}
              onClick={handleReseal}
              className="inline-flex min-h-11 lg:min-h-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#d9ccb8] bg-[#fcf9f2] px-3.5 py-1.5 text-xs font-medium text-[#29221d] transition-colors hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Re-seal
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Contained Theme World desk mat — ambient layer clipped separately so 3D envelope V-flap never clips */}
      <div
        className="relative overflow-visible rounded-2xl border border-[#dfd4c1] p-5 sm:p-9 transition-colors duration-400"
        style={{
          backgroundColor: surface.deskBg,
          color: deskInk,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
        >
          <AmbientLayer effect={snapshot.ambientEffect} contained boosted={isUnsealed} />
        </div>

        <div className="relative z-10">
          <EnvelopeScene
            key={activeWorld.id}
            envelope={envelope}
            motionMood={snapshot.motionMood}
            themeWorldSlug={snapshot.themeWorldSlug}
            accentColor={surface.accentColor}
            cardBg={surface.cardBg}
            ambientEffect={snapshot.ambientEffect}
            isDark={surface.isDark}
            senderLabel={SAMPLE_CONTENT.senderName}
            recipientLabel={SAMPLE_CONTENT.recipientName}
            isUnsealed={isUnsealed}
            onUnseal={() => setIsUnsealed(true)}
          >
            <div className="space-y-4">
              <div
                onClick={() => {
                  if (!isFlipped && !window.getSelection()?.toString()) {
                    setIsFlipped(true);
                  }
                }}
                className={isFlipped ? "rounded-xl" : "cursor-pointer rounded-xl"}
              >
                <FlippablePostcard
                  isFlipped={isFlipped}
                  motionMood={snapshot.motionMood}
                  front={
                    <PostcardFrontFace
                      theme={snapshot}
                      content={SAMPLE_CONTENT}
                    />
                  }
                  back={
                    <PostcardBackFace
                      theme={snapshot}
                      content={SAMPLE_CONTENT}
                    />
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsFlipped((f) => !f)}
                  className="inline-flex min-h-11 lg:min-h-0 cursor-pointer items-center gap-1.5 rounded-full bg-white/95 px-4 py-2 text-xs font-medium text-[#29221d] shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8b6b4a]"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  {isFlipped ? "Show Front" : "Flip to Read Back"}
                </button>
              </div>
            </div>
          </EnvelopeScene>
        </div>
      </div>
    </motion.div>
  );
}
