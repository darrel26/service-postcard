"use client";

import {
  useId,
  useMemo,
  useRef,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import {
  getEnvelopeChoreography,
  getMoodSprings,
  LANDING_EASE,
  resolveThemeOpeningProfile,
  type ThemeOpeningProfile,
} from "@/lib/motion-presets";
import {
  getAccessibleInk,
  type AmbientEffectConfig,
  type EnvelopeConfig,
  type MotionMood,
} from "@/lib/themes";
import { WaxSeal } from "./WaxSeal";

interface EnvelopeSceneProps {
  envelope: EnvelopeConfig;
  motionMood: MotionMood;
  themeWorldSlug?: string;
  accentColor?: string;
  cardBg?: string;
  ambientEffect?: AmbientEffectConfig | null;
  isDark?: boolean;
  recipientLabel?: string;
  senderLabel?: string;
  isUnsealed: boolean;
  onUnseal: () => void;
  children: ReactNode;
}

const AIR_MAIL_STRIPE_BG =
  "repeating-linear-gradient(135deg, #b84035 0 10px, #f8f4ea 10px 17px, #264f73 17px 27px, #f8f4ea 27px 34px)";

function seededUnit(index: number, salt: number): number {
  const x = Math.sin(index * 91.7 + salt * 213.3) * 43758.5453;
  return x - Math.floor(x);
}

interface BurstParticle {
  id: number;
  dx: number;
  dy: number;
  size: number;
  rotate: number;
  delay: number;
  duration: number;
}

function buildSealBurstParticles(
  opening: ThemeOpeningProfile,
  hasSprite: boolean
): BurstParticle[] {
  return Array.from({ length: opening.burstCount }, (_, i) => {
    const ratio = i / Math.max(1, opening.burstCount);
    const angle =
      opening.burstPattern === "streak"
        ? (i % 2 === 0 ? 0 : Math.PI) + (seededUnit(i, 3) - 0.5) * 0.45
        : ratio * Math.PI * 2 + (seededUnit(i, 1) - 0.5) * 0.35;

    const radiusBase =
      opening.burstPattern === "streak"
        ? 68 + seededUnit(i, 2) * 72
        : opening.burstPattern === "starburst"
          ? 56 + seededUnit(i, 2) * 58
          : opening.burstPattern === "confetti"
            ? 54 + seededUnit(i, 2) * 66
            : 44 + seededUnit(i, 2) * 52;

    const dx = Math.cos(angle) * radiusBase;
    const dy = Math.sin(angle) * radiusBase + opening.burstRiseBias;

    return {
      id: i,
      dx,
      dy,
      size: hasSprite
        ? 14 + seededUnit(i, 4) * 12
        : opening.burstPattern === "confetti"
          ? 6 + seededUnit(i, 4) * 5
          : 4 + seededUnit(i, 4) * 5,
      rotate: (seededUnit(i, 5) - 0.5) * 200,
      delay: seededUnit(i, 6) * 0.08,
      duration:
        opening.archetype === "candlelit" || opening.archetype === "botanical"
          ? 0.78 + seededUnit(i, 7) * 0.28
          : 0.52 + seededUnit(i, 7) * 0.22,
    };
  });
}

export function EnvelopeScene({
  envelope,
  motionMood,
  themeWorldSlug,
  accentColor,
  cardBg,
  ambientEffect,
  isDark,
  recipientLabel,
  senderLabel,
  isUnsealed,
  onUnseal,
  children,
}: EnvelopeSceneProps) {
  const prefersReduced = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const springs = getMoodSprings(motionMood);
  const choreography = getEnvelopeChoreography(motionMood);

  const bodyInk = getAccessibleInk(envelope.bodyBg, "#fcf9f2", "#29221d");
  const flapInk = getAccessibleInk(envelope.flapBg, "#fcf9f2", "#29221d");
  const isDarkEnvelope =
    getAccessibleInk(envelope.bodyBg, "#ffffff", "#000000") === "#ffffff";

  const opening = useMemo(
    () =>
      resolveThemeOpeningProfile({
        themeWorldSlug,
        motionMood,
        isDark: isDark ?? isDarkEnvelope,
        accentColor,
        ambientEffect,
      }),
    [themeWorldSlug, motionMood, isDark, isDarkEnvelope, accentColor, ambientEffect]
  );

  const glowColor =
    ambientEffect?.color || accentColor || opening.fallbackGlowColor;
  const spriteUrl = ambientEffect?.spriteUrl;
  const burstParticles = useMemo(
    () => buildSealBurstParticles(opening, Boolean(spriteUrl)),
    [opening, spriteUrl]
  );

  const initiallyUnsealedRef = useRef(isUnsealed);
  if (!isUnsealed) {
    initiallyUnsealedRef.current = false;
  }
  const skipEnvelopeCurtain = isUnsealed && initiallyUnsealedRef.current;

  const cardRevealDelaySec = skipEnvelopeCurtain
    ? 0
    : Math.max(choreography.cardDelay, (opening.linerHoldMs - 110) / 1000);

  // Luminance-aware material tokens so both light cotton and dark velvet envelopes feel authentic
  const creaseShadow = isDarkEnvelope
    ? "rgba(0, 0, 0, 0.46)"
    : "rgba(41, 34, 29, 0.13)";
  const edgeHighlight = isDarkEnvelope
    ? "rgba(255, 248, 235, 0.15)"
    : "rgba(255, 255, 255, 0.72)";
  const foldWingTint = isDarkEnvelope
    ? "rgba(0, 0, 0, 0.16)"
    : "rgba(41, 34, 29, 0.035)";
  const bottomPocketTint = isDarkEnvelope
    ? "rgba(255, 248, 235, 0.03)"
    : "rgba(255, 255, 255, 0.22)";
  const envelopeShadow = isDarkEnvelope
    ? "0 26px 52px -14px rgba(0, 0, 0, 0.52), 0 10px 20px -8px rgba(0, 0, 0, 0.36)"
    : "0 22px 44px -14px rgba(41, 34, 29, 0.22), 0 8px 16px -6px rgba(41, 34, 29, 0.12)";
  const peekCardBg = cardBg || (isDarkEnvelope ? "#231c18" : "#fdfaf3");

  // Subtle pointer-responsive 3D micro-tilt on desktop hover when sealed
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);
  const smoothX = useSpring(pointerX, { stiffness: 180, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 180, damping: 24 });

  const tiltX = useTransform(
    smoothY,
    [0, 1],
    [choreography.hoverTiltMaxDeg, -choreography.hoverTiltMaxDeg]
  );
  const tiltY = useTransform(
    smoothX,
    [0, 1],
    [-choreography.hoverTiltMaxDeg, choreography.hoverTiltMaxDeg]
  );
  const glareX = useTransform(smoothX, [0, 1], [15, 85]);
  const glareY = useTransform(smoothY, [0, 1], [10, 90]);
  const glareOpacity = useMotionValue(0);
  const smoothGlareOpacity = useSpring(glareOpacity, {
    stiffness: 200,
    damping: 26,
  });
  const glareBackground = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, ${
    isDarkEnvelope ? "rgba(255, 246, 230, 0.14)" : "rgba(255, 255, 255, 0.42)"
  } 0%, transparent 62%)`;

  const stageRectRef = useRef<DOMRect | null>(null);

  function handlePointerEnter(e: PointerEvent<HTMLDivElement>) {
    if (prefersReduced || isUnsealed || e.pointerType !== "mouse") return;
    stageRectRef.current = e.currentTarget.getBoundingClientRect();
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (prefersReduced || isUnsealed || e.pointerType !== "mouse") return;
    const rect =
      stageRectRef.current ?? e.currentTarget.getBoundingClientRect();
    stageRectRef.current = rect;
    if (!rect.width || !rect.height) return;
    pointerX.set((e.clientX - rect.left) / rect.width);
    pointerY.set((e.clientY - rect.top) / rect.height);
    glareOpacity.set(1);
  }

  function handlePointerLeave() {
    stageRectRef.current = null;
    pointerX.set(0.5);
    pointerY.set(0.5);
    glareOpacity.set(0);
  }

  // Shared procedural stationery liner pattern when no custom linerImageUrl is provided
  const proceduralLinerStyle = envelope.linerImageUrl
    ? {
        backgroundImage: `url("${envelope.linerImageUrl}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : {
        backgroundColor: envelope.flapBg,
        backgroundImage: isDarkEnvelope
          ? `repeating-linear-gradient(135deg, rgba(255,248,235,0.06) 0 1px, transparent 1px 11px), repeating-linear-gradient(45deg, rgba(255,248,235,0.04) 0 1px, transparent 1px 11px)`
          : `repeating-linear-gradient(135deg, rgba(41,34,29,0.055) 0 1px, transparent 1px 11px), repeating-linear-gradient(45deg, rgba(41,34,29,0.035) 0 1px, transparent 1px 11px)`,
      };

  const linerSpillGradient =
    opening.linerSpillStyle === "hearth-up"
      ? `radial-gradient(ellipse 85% 75% at 50% 95%, ${glowColor} 0%, transparent 72%)`
      : opening.linerSpillStyle === "champagne-sweep"
        ? `linear-gradient(125deg, transparent 18%, ${glowColor} 50%, transparent 82%)`
        : opening.linerSpillStyle === "cinema-gate"
          ? `linear-gradient(90deg, transparent 8%, ${glowColor} 50%, transparent 92%)`
          : opening.linerSpillStyle === "sunbeam"
            ? `linear-gradient(135deg, ${glowColor} 0%, transparent 68%)`
            : opening.linerSpillStyle === "festive-pop"
              ? `radial-gradient(circle at 50% 60%, ${glowColor} 0%, transparent 70%)`
              : `radial-gradient(ellipse 80% 60% at 50% 85%, ${glowColor} 0%, transparent 74%)`;

  const paperGrainSvg = (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: isDarkEnvelope ? 0.065 : 0.045 }}
    >
      <filter id={`grain-${uid}`}>
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.85"
          numOctaves="2"
          stitchTiles="stitch"
        />
      </filter>
      <rect width="100%" height="100%" filter={`url(#grain-${uid})`} />
    </svg>
  );

  const pocketFoldsSvg = (
    <svg
      viewBox="0 0 600 360"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Left side wing fold */}
      <polygon points="0,0 288,185 0,360" fill={foldWingTint} />
      {/* Right side wing fold */}
      <polygon points="600,0 312,185 600,360" fill={foldWingTint} />
      {/* Side wing crease hairlines */}
      <line
        x1="0"
        y1="360"
        x2="288"
        y2="185"
        stroke={creaseShadow}
        strokeWidth="1.2"
      />
      <line
        x1="600"
        y1="360"
        x2="312"
        y2="185"
        stroke={creaseShadow}
        strokeWidth="1.2"
      />
      {/* Bottom pocket trapezoid */}
      <polygon
        points="0,360 226,192 374,192 600,360"
        fill={envelope.bodyBg}
      />
      <polygon
        points="0,360 226,192 374,192 600,360"
        fill={bottomPocketTint}
      />
      {/* Subtle folded edge shadow & paper highlight along the bottom pocket seam */}
      <polyline
        points="0,360 226,192 374,192 600,360"
        fill="none"
        stroke={creaseShadow}
        strokeWidth="2.5"
      />
      <polyline
        points="0,360 226,193.5 374,193.5 600,360"
        fill="none"
        stroke={edgeHighlight}
        strokeWidth="1.2"
      />
    </svg>
  );

  const vFlapSvgFront = (
    <svg
      viewBox="0 0 600 220"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* Main V-flap silhouette with gently rounded point */}
      <path
        d="M0,0 L600,0 L600,36 L326,204 Q300,219 274,204 L0,36 Z"
        fill={envelope.flapBg}
      />
      {/* Soft top-to-bottom paper light falloff */}
      <defs>
        <linearGradient id={`flap-sheen-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={isDarkEnvelope ? "#fff8eb" : "#ffffff"}
            stopOpacity={isDarkEnvelope ? "0.08" : "0.32"}
          />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.06" />
        </linearGradient>
      </defs>
      <path
        d="M0,0 L600,0 L600,36 L326,204 Q300,219 274,204 L0,36 Z"
        fill={`url(#flap-sheen-${uid})`}
      />
      {/* Luxury inset letterpress V-trim line */}
      <path
        d="M14,10 L586,10 L586,32 L322,192 Q300,205 278,192 L14,32 Z"
        fill="none"
        stroke={envelope.borderColor}
        strokeOpacity={isDarkEnvelope ? "0.55" : "0.6"}
        strokeWidth="1"
      />
      {/* Crisp bottom fold border */}
      <path
        d="M0,36 L274,204 Q300,219 326,204 L600,36"
        fill="none"
        stroke={envelope.borderColor}
        strokeWidth="1.4"
      />
    </svg>
  );

  if (prefersReduced) {
    return (
      <div
        className="w-full"
        data-reduced-motion="true"
        data-opening-archetype={opening.archetype}
      >
        <AnimatePresence mode="wait">
          {!isUnsealed ? (
            <motion.div
              key="sealed-envelope"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="relative mx-auto flex aspect-[5/3] min-h-[200px] sm:min-h-[344px] w-full max-w-xl cursor-pointer flex-col items-center justify-between overflow-hidden rounded-[14px] border"
              onClick={onUnseal}
              style={{
                backgroundColor: envelope.bodyBg,
                borderColor: envelope.borderColor,
                color: bodyInk,
                boxShadow: envelopeShadow,
              }}
            >
              {paperGrainSvg}
              {pocketFoldsSvg}
              {envelope.stripeBorder && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-20 h-2"
                    style={{ backgroundImage: AIR_MAIL_STRIPE_BG }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-2"
                    style={{ backgroundImage: AIR_MAIL_STRIPE_BG }}
                  />
                </>
              )}

              {/* Pointed V-Flap (static for reduced motion) */}
              <div
                className="relative z-10 flex h-[60%] w-full flex-col items-center justify-start pt-4 sm:pt-8 px-4 sm:px-6 text-center"
                style={{
                  color: flapInk,
                  filter: `drop-shadow(0 8px 14px ${creaseShadow})`,
                }}
              >
                {vFlapSvgFront}
                <div className="relative z-10 mx-auto max-w-[78%] sm:max-w-[74%]">
                  <p className="line-clamp-1 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] sm:tracking-[0.22em] opacity-85">
                    {senderLabel ? `From ${senderLabel}` : "Sealed Stationery"}
                  </p>
                  {recipientLabel && (
                    <p className="mt-0.5 sm:mt-1.5 line-clamp-1 sm:line-clamp-2 font-serif text-base sm:text-2xl leading-snug">
                      For {recipientLabel}
                    </p>
                  )}
                </div>
              </div>

              {/* Wax Seal centered at V-flap apex */}
              <div className="relative z-20 -mt-8 sm:-mt-10 flex flex-col items-center pb-3.5 sm:pb-7">
                <WaxSeal
                  envelope={envelope}
                  motionMood={motionMood}
                  onBreak={onUnseal}
                />
                <p className="mt-2 sm:mt-4 text-[11px] sm:text-xs tracking-wide opacity-85">
                  Tap the seal to open
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="revealed-postcard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.24 }}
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
      data-motion-mood={motionMood}
      data-opening-archetype={opening.archetype}
    >
      {/* 3-Act Theatrical Envelope Stage — stays centered during unsealing curtain-raise, then fades cleanly with zero layout thrash */}
      {!skipEnvelopeCurtain && (
      <motion.div
          aria-hidden={isUnsealed}
          animate={
            isUnsealed
              ? {
                  opacity: [1, 1, 0],
                  y: [0, 6, 36],
                  scale: [1, 0.99, 0.93],
                }
              : { opacity: 1, y: 0, scale: 1 }
          }
          transition={
            isUnsealed
              ? {
                  duration: (opening.linerHoldMs + 340) / 1000,
                  times: [0, opening.linerHoldMs / (opening.linerHoldMs + 340), 1],
                  ease: LANDING_EASE,
                }
              : { duration: 0.28, ease: LANDING_EASE }
          }
          className={`mx-auto w-full max-w-xl overflow-visible ${
            isUnsealed
              ? "pointer-events-none absolute inset-x-0 top-0 z-30"
              : "relative z-20 cursor-pointer"
          }`}
          style={{ perspective: 1200 }}
          onClick={() => {
            if (!isUnsealed) onUnseal();
          }}
          onPointerEnter={handlePointerEnter}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          {/* Theme-Matched Ambient Desk Aura framing the sealed envelope and blooming on unseal */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={
              isUnsealed
                ? {
                    opacity: [opening.sealedAuraOpacity, opening.sealedAuraOpacity * 1.55, 0],
                    scale: [1, 1.14, 1.2],
                  }
                : { opacity: opening.sealedAuraOpacity, scale: 1 }
            }
            transition={
              isUnsealed
                ? {
                    duration: (opening.linerHoldMs + 260) / 1000,
                    ease: LANDING_EASE,
                  }
                : { duration: 0.72, ease: LANDING_EASE }
            }
            className="pointer-events-none absolute -inset-x-6 -inset-y-5 -z-10 rounded-[32px] blur-2xl"
            style={{
              background: `radial-gradient(ellipse 78% 70% at 50% 52%, ${glowColor} 0%, transparent 72%)`,
            }}
          />

          <motion.div
            initial={choreography.arrivalInitial}
            animate={
              isUnsealed
                ? { opacity: 1, y: 0, scale: 1, rotate: 0 }
                : { opacity: 1, y: 0, scale: 1, rotate: 0 }
            }
            transition={springs.paperSettle}
            style={{
              rotateX: isUnsealed ? 0 : tiltX,
              rotateY: isUnsealed ? 0 : tiltY,
              transformStyle: "preserve-3d",
            }}
            className={`relative w-full ${
              isUnsealed ? "pointer-events-none" : ""
            }`}
          >
            {/* Clipped Envelope Pocket Body */}
            <div
              className="relative aspect-[5/3] min-h-[200px] sm:min-h-[344px] w-full overflow-hidden rounded-[14px] border"
              style={{
                backgroundColor: envelope.bodyBg,
                borderColor: envelope.borderColor,
                color: bodyInk,
                boxShadow: `${envelopeShadow}, inset 0 1px 0 ${edgeHighlight}`,
                transition: "background-color 300ms ease, border-color 300ms ease",
              }}
            >
              {/* Interior Pocket Liner (revealed behind the opening flap) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[68%]"
                style={proceduralLinerStyle}
              />

              {/* Act II — Theme-Matched Interior Light Spill blooming out of the opened pocket */}
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={
                  isUnsealed
                    ? { opacity: [0, 0.55, 0.25], scale: [0.92, 1.04, 1.08] }
                    : { opacity: 0, scale: 0.92 }
                }
                transition={{
                  duration: opening.linerHoldMs / 1000 + 0.12,
                  delay: choreography.flapDelay,
                  ease: LANDING_EASE,
                }}
                className="pointer-events-none absolute inset-0 z-[4] mix-blend-screen"
                style={{ background: linerSpillGradient }}
              />

              {/* Act II — Physical Stationery Card-Edge Peek rising from inside the pocket */}
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={
                  isUnsealed
                    ? { y: ["62%", "8%"], opacity: [0, 1] }
                    : { y: "62%", opacity: 0 }
                }
                transition={{
                  duration: (opening.linerHoldMs * 0.72) / 1000,
                  delay: choreography.flapDelay + 0.14,
                  ease: LANDING_EASE,
                }}
                className="pointer-events-none absolute inset-x-7 top-6 bottom-6 z-[5] rounded-lg border shadow-lg"
                style={{
                  backgroundColor: peekCardBg,
                  borderColor: envelope.borderColor,
                }}
              >
                {/* Delicate inner frame hint on the emerging stationery edge */}
                <div
                  className="m-2.5 h-full rounded-[6px] border opacity-35"
                  style={{ borderColor: glowColor }}
                />
              </motion.div>

              {/* Tactile Paper / Velvet Micro-Grain */}
              {paperGrainSvg}

              {/* Diagonal Side & Bottom Envelope Pocket Folds (sit IN FRONT of the emerging card edge!) */}
              <div className="pointer-events-none absolute inset-0 z-[8]">
                {pocketFoldsSvg}
              </div>

              {/* Optional Vintage Air-Mail Top & Bottom Trim */}
              {envelope.stripeBorder && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-20 h-2"
                    style={{ backgroundImage: AIR_MAIL_STRIPE_BG }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-2"
                    style={{ backgroundImage: AIR_MAIL_STRIPE_BG }}
                  />
                </>
              )}

              {/* Dynamic Pointer-Tracked Specular Paper Glare */}
              {!isUnsealed && (
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10"
                  style={{
                    background: glareBackground,
                    opacity: smoothGlareOpacity,
                  }}
                />
              )}

              {/* Quiet Unseal Prompt anchored on the lower pocket */}
              <AnimatePresence>
                {!isUnsealed && (
                  <motion.p
                    key="unseal-prompt"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.84 }}
                    exit={{ opacity: 0, transition: { duration: 0.16 } }}
                    transition={{ duration: 0.3, delay: 0.12 }}
                    className="pointer-events-none absolute inset-x-0 bottom-3.5 sm:bottom-6 z-10 text-center text-[11px] sm:text-xs tracking-wide"
                  >
                    Tap the wax seal to unseal
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            {/* 3D Hinged Pointed V-Flap (unclipped so it opens naturally upward in 3D space) */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[60%]"
              style={{ perspective: 1200 }}
            >
              <motion.div
                animate={{
                  rotateX: isUnsealed ? choreography.flapOpenRotateX : 0,
                }}
                transition={{
                  ...springs.envelopeFlap,
                  delay: isUnsealed ? choreography.flapDelay : 0,
                }}
                style={{
                  transformOrigin: "top center",
                  transformStyle: "preserve-3d",
                  filter: isUnsealed
                    ? "none"
                    : `drop-shadow(0 10px 16px ${creaseShadow})`,
                }}
                className="preserve-3d relative h-full w-full"
              >
                {/* Front face of the V-flap */}
                <div
                  className="backface-hidden absolute inset-0 flex flex-col items-center justify-start overflow-hidden rounded-t-[14px] pt-4 sm:pt-9 px-4 sm:px-6 text-center"
                  style={{
                    color: flapInk,
                    backfaceVisibility: "hidden",
                    WebkitBackfaceVisibility: "hidden",
                  }}
                >
                  {vFlapSvgFront}
                  {envelope.stripeBorder && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-2"
                      style={{ backgroundImage: AIR_MAIL_STRIPE_BG }}
                    />
                  )}
                  <div className="relative z-10 mx-auto max-w-[78%] sm:max-w-[74%]">
                    <p className="line-clamp-1 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] sm:tracking-[0.22em] opacity-85">
                      {senderLabel ? `From ${senderLabel}` : "Sealed Stationery"}
                    </p>
                    {recipientLabel && (
                      <p className="mt-0.5 sm:mt-1.5 line-clamp-1 sm:line-clamp-2 font-serif text-base sm:text-2xl leading-snug tracking-[-0.01em]">
                        For {recipientLabel}
                      </p>
                    )}
                  </div>
                </div>

                {/* Back face of the V-flap (reveals the painted envelope liner as it hinges open) */}
                <div
                  aria-hidden="true"
                  className="backface-hidden absolute inset-0 overflow-hidden rounded-t-[14px]"
                  style={{
                    transform: "rotateX(180deg)",
                    backfaceVisibility: "hidden",
                    WebkitBackfaceVisibility: "hidden",
                    clipPath:
                      "polygon(0 0, 100% 0, 100% 16%, 50% 98%, 0 16%)",
                    ...proceduralLinerStyle,
                  }}
                >
                  {/* Subtle light kiss sweeping across the revealed liner */}
                  <motion.div
                    initial={false}
                    animate={
                      isUnsealed
                        ? { x: ["-120%", "130%"], opacity: [0, 0.45, 0] }
                        : { x: "-120%", opacity: 0 }
                    }
                    transition={{
                      duration: 0.72,
                      delay: choreography.flapDelay + 0.16,
                      ease: LANDING_EASE,
                    }}
                    className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${glowColor}, transparent)`,
                    }}
                  />
                </div>
              </motion.div>
            </div>

            {/* Hand-Poured Wax Seal + Act I Theme-Specific Seal-Break Particle & Light Burst */}
            {/* Lifted to translateZ(48px) so 3D preserve-3d hover tilt never occludes click hit-testing in Safari or Chromium */}
            <div
              className="pointer-events-none absolute inset-x-0 top-[60%] z-30 flex justify-center"
              style={{ transform: "translateY(-50%) translateZ(48px)" }}
            >
              <AnimatePresence>
                {!isUnsealed && (
                  <WaxSeal
                    key="wax-seal"
                    envelope={envelope}
                    motionMood={motionMood}
                    glowColor={glowColor}
                    breathScale={opening.sealBreathScale}
                    className="pointer-events-auto"
                    onBreak={onUnseal}
                  />
                )}
              </AnimatePresence>

              {/* One-shot Seal-Break Burst anchored right at the wax seal apex */}
              {isUnsealed && (
                <div
                  key="seal-burst"
                  aria-hidden="true"
                  data-seal-burst={opening.burstPattern}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  {/* Expanding warm light ripple or cinema anamorphic streak */}
                  {opening.burstPattern === "streak" ? (
                    <motion.span
                      initial={{ scaleX: 0.15, opacity: 0.9 }}
                      animate={{ scaleX: 3.4, opacity: 0 }}
                      transition={{ duration: 0.46, ease: LANDING_EASE }}
                      className="h-[2px] w-28 rounded-full blur-[1px]"
                      style={{
                        background: `linear-gradient(90deg, transparent, ${glowColor}, transparent)`,
                      }}
                    />
                  ) : (
                    <motion.span
                      initial={{ scale: 0.45, opacity: 0.72 }}
                      animate={{ scale: 2.6, opacity: 0 }}
                      transition={{
                        duration:
                          opening.archetype === "candlelit" ||
                          opening.archetype === "botanical"
                            ? 0.68
                            : 0.48,
                        ease: LANDING_EASE,
                      }}
                      className="h-20 w-20 rounded-full border-2 blur-[0.5px]"
                      style={{
                        borderColor: glowColor,
                        boxShadow: `0 0 24px ${glowColor}`,
                      }}
                    />
                  )}

                  {/* Theme-matched radial burst motes / sprites */}
                  {burstParticles.map((p) => (
                    <motion.span
                      key={p.id}
                      initial={{ x: 0, y: 0, scale: 0.35, opacity: 0, rotate: 0 }}
                      animate={{
                        x: p.dx,
                        y: p.dy,
                        scale: [0.35, 1.1, 0.5],
                        opacity: [0, 0.95, 0],
                        rotate: p.rotate,
                      }}
                      transition={{
                        duration: p.duration,
                        delay: p.delay,
                        ease: LANDING_EASE,
                      }}
                      className="absolute flex items-center justify-center"
                    >
                      {spriteUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={spriteUrl}
                          alt=""
                          style={{ width: p.size, height: p.size }}
                          className="object-contain"
                        />
                      ) : (
                        <span
                          className={
                            opening.burstPattern === "confetti"
                              ? "block rounded-[2px]"
                              : "block rounded-full"
                          }
                          style={{
                            width: p.size,
                            height:
                              opening.burstPattern === "confetti"
                                ? p.size * 0.65
                                : p.size,
                            backgroundColor: glowColor,
                            boxShadow: `0 0 ${Math.round(p.size * 1.8)}px ${glowColor}`,
                          }}
                        />
                      )}
                    </motion.span>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
      </motion.div>
      )}

      {/* Act III — Hero Postcard Emergence with 3D Pitch Settle & Theme Light Kiss */}
      <AnimatePresence>
        {isUnsealed && (
          <motion.div
            key="emerged-card"
            style={{ perspective: 1200 }}
            className="relative z-20 w-full"
          >
            <motion.div
              initial={{
                y: choreography.cardInitial.y,
                scale: choreography.cardInitial.scale,
                rotate: choreography.cardInitial.rotate,
                rotateX: opening.cardEntryRotateX,
                opacity: 0,
              }}
              animate={{
                y: 0,
                scale: 1,
                rotate: 0,
                rotateX: 0,
                opacity: 1,
              }}
              exit={{
                y: 32,
                scale: 0.95,
                opacity: 0,
                transition: { duration: 0.22, ease: [0.4, 0, 1, 1] },
              }}
              transition={{
                ...springs.paperSettle,
                delay: cardRevealDelaySec,
              }}
              style={{ transformOrigin: "center bottom" }}
              className="relative w-full"
            >
              {children}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
