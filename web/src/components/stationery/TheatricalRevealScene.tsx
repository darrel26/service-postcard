"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { FastForward } from "lucide-react";
import { LANDING_EASE } from "@/lib/motion-presets";
import {
  getAccessibleInk,
  type AmbientEffectConfig,
  type EnvelopeConfig,
  type MotionMood,
  type RevealCameraMove,
  type RevealSceneConfig,
  type RevealSceneLayer,
} from "@/lib/themes";
import { EnvelopeScene } from "./EnvelopeScene";

export type TheatricalBeat =
  | "sealed"
  | "close-up"
  | "break"
  | "crossing"
  | "establishing"
  | "landing"
  | "revealed";

export type SceneAssetStatus = "idle" | "loading" | "ready" | "failed";

export interface TheatricalRevealSceneProps {
  revealScene?: RevealSceneConfig | null;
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
  /** Render stage inside its parent container (e.g. /admin preview) instead of full viewport. */
  contained?: boolean;
  /** Override OS prefers-reduced-motion (useful in preview sandboxes). */
  forceReducedMotion?: boolean;
  onUnsealStart?: () => void;
  onBeatChange?: (beat: TheatricalBeat) => void;
  onRevealComplete: () => void;
  onSkip?: () => void;
  children: ReactNode;
}

/**
 * Minimum stagger interval (seconds) for staggered-glow / neon-ignite so
 * luminance state changes stay strictly below 3 flashes/second (max ~2.38/s).
 */
export const MIN_SAFE_STAGGER_SEC = 0.42;

const PORTAL_EASE = [0.6, 0, 0.8, 0.4] as const;
const LAYER_EASE = [0.2, 0.8, 0.2, 1] as const;
const CARD_SPRING = {
  type: "spring" as const,
  stiffness: 185,
  damping: 20,
  mass: 0.9,
};

function getDefaultPortalZoom(cameraMove: RevealCameraMove): number {
  switch (cameraMove) {
    case "forward-glide":
      return 6.5;
    case "push-through":
      return 5.0;
    case "push-then-pan":
      return 4.2;
    case "pan-horizontal":
      return 2.6;
    case "still-drift":
    default:
      return 1.18;
  }
}

function getLayerEntryOffset(
  layer: RevealSceneLayer,
  isBaseBackdrop: boolean
): { x: string; y: string } {
  // Full-bleed depth-0 backdrops only drift subtly (covered by entryScale >= 1.12)
  // so they never expose hard-edged empty voids while entering.
  const amount = isBaseBackdrop ? "5%" : "44%";
  switch (layer.enterFrom) {
    case "left":
      return { x: `-${amount}`, y: "0%" };
    case "right":
      return { x: amount, y: "0%" };
    case "top":
      return { x: "0%", y: `-${amount}` };
    case "bottom":
      return { x: "0%", y: amount };
    default:
      return { x: "0%", y: "0%" };
  }
}

function getCameraTransform(
  cameraMove: RevealCameraMove,
  beat: TheatricalBeat,
  depth: number
): { scale: number; x: string; y: string } {
  const parallax = 1 + depth * 0.2;
  if (beat === "landing" || beat === "revealed") {
    return { scale: 1, x: "0%", y: "0%" };
  }
  switch (cameraMove) {
    case "push-through":
      // Monotonic settle from crossing -> establishing -> landing (no zoom-out rebound)
      return {
        scale: beat === "establishing" ? 1 + 0.03 * parallax : 1 + 0.06 * parallax,
        x: "0%",
        y: "0%",
      };
    case "push-then-pan":
      return {
        scale: beat === "establishing" ? 1 + 0.03 * parallax : 1 + 0.06 * parallax,
        x: beat === "establishing" ? `${-2.5 * parallax}%` : "0%",
        y: "0%",
      };
    case "pan-horizontal":
      return {
        scale: 1.04,
        x: beat === "establishing" ? `${-3 * parallax}%` : `${2 * parallax}%`,
        y: "0%",
      };
    case "forward-glide":
      return {
        scale: beat === "establishing" ? 1 + 0.04 * parallax : 1 + 0.08 * parallax,
        x: "0%",
        y: beat === "establishing" ? `${-1 * parallax}%` : "0%",
      };
    case "still-drift":
    default:
      return {
        scale: beat === "establishing" ? 1 + 0.01 * parallax : 1 + 0.02 * parallax,
        x: "0%",
        y: beat === "establishing" ? `${0.8 * parallax}%` : "0%",
      };
  }
}

function getSealBreakTarget(breakEffect: RevealSceneConfig["breakEffect"]) {
  switch (breakEffect) {
    case "paw-swat":
      return { scale: 1.65, rotate: 42, x: 52, y: -18, opacity: 0 };
    case "frost-spread":
      return { scale: 1.75, rotate: -14, x: 0, y: 0, opacity: 0 };
    case "neon-ignite":
      return { scale: 1.9, rotate: 22, x: 0, y: 0, opacity: 0 };
    case "wax-soften":
      return { scale: 1.35, rotate: 6, x: 0, y: 10, opacity: 0 };
    case "paper-part":
    default:
      return { scale: 1.8, rotate: 25, x: 0, y: 0, opacity: 0 };
  }
}

export function TheatricalRevealScene({
  revealScene,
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
  contained = false,
  forceReducedMotion = false,
  onUnsealStart,
  onBeatChange,
  onRevealComplete,
  onSkip,
  children,
}: TheatricalRevealSceneProps) {
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || forceReducedMotion);

  const [beat, setBeat] = useState<TheatricalBeat>(
    isUnsealed ? "revealed" : "sealed"
  );
  const [assetStatus, setAssetStatus] = useState<SceneAssetStatus>("idle");
  const [usingFallback, setUsingFallback] = useState(false);

  const timersRef = useRef<number[]>([]);
  const sfxAudioRef = useRef<HTMLAudioElement | null>(null);
  const assetStatusRef = useRef<SceneAssetStatus>("idle");
  const completedRef = useRef(isUnsealed);
  const prevUnsealedRef = useRef(isUnsealed);

  const hasScene = Boolean(revealScene && revealScene.layers.length > 0);
  const sortedLayers = useMemo(() => {
    if (!revealScene) return [];
    return [...revealScene.layers].sort((a, b) => a.depth - b.depth);
  }, [revealScene]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopSfx = useCallback(() => {
    const el = sfxAudioRef.current;
    if (!el) return;
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore audio teardown errors in restricted environments
    }
  }, []);

  const updateBeat = useCallback(
    (next: TheatricalBeat) => {
      setBeat(next);
      onBeatChange?.(next);
    },
    [onBeatChange]
  );

  // Support external Replay (isUnsealed transitioning true -> false)
  useEffect(() => {
    if (prevUnsealedRef.current && !isUnsealed) {
      clearTimers();
      stopSfx();
      completedRef.current = false;
      setUsingFallback(false);
      updateBeat("sealed");
    }
    prevUnsealedRef.current = isUnsealed;
  }, [isUnsealed, clearTimers, stopSfx, updateBeat]);

  // Non-blocking background preloading of scene layer images while sealed.
  useEffect(() => {
    if (!hasScene || !revealScene || prefersReduced || isUnsealed) {
      return;
    }

    let cancelled = false;
    setAssetStatus("loading");
    assetStatusRef.current = "loading";

    const loaders = revealScene.layers.map(
      (layer) =>
        new Promise<void>((resolve, reject) => {
          const img = new window.Image();
          img.onload = () => resolve();
          img.onerror = () => reject(new Error(`Failed to load ${layer.id}`));
          img.src = layer.imageUrl;
        })
    );

    Promise.all(loaders)
      .then(() => {
        if (cancelled) return;
        setAssetStatus("ready");
        assetStatusRef.current = "ready";
      })
      .catch(() => {
        if (cancelled) return;
        setAssetStatus("failed");
        assetStatusRef.current = "failed";
      });

    return () => {
      cancelled = true;
    };
  }, [hasScene, revealScene, prefersReduced, isUnsealed]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopSfx();
    };
  }, [clearTimers, stopSfx]);

  const finishReveal = useCallback(
    (wasSkipped: boolean) => {
      if (completedRef.current) return;
      completedRef.current = true;
      clearTimers();
      stopSfx();
      updateBeat("revealed");
      if (wasSkipped) {
        onSkip?.();
      }
      onRevealComplete();
    },
    [clearTimers, stopSfx, updateBeat, onSkip, onRevealComplete]
  );

  const handleSkip = useCallback(() => {
    finishReveal(true);
  }, [finishReveal]);

  const startSfxFromGesture = useCallback(() => {
    if (!revealScene?.sfxAudioUrl || !sfxAudioRef.current) return;
    const el = sfxAudioRef.current;
    try {
      el.currentTime = 0;
      el.volume = 0.7;
      const promise = el.play();
      if (promise && typeof promise.catch === "function") {
        promise.catch(() => {
          // Work silently when muted or autoplay-blocked
        });
      }
    } catch {
      // Work silently when audio is unavailable
    }
  }, [revealScene?.sfxAudioUrl]);

  const handleFallbackUnseal = useCallback(() => {
    onUnsealStart?.();
    finishReveal(false);
  }, [onUnsealStart, finishReveal]);

  const handleSealActivate = useCallback(() => {
    if (completedRef.current || beat !== "sealed") return;

    // 1. Explicit prefers-reduced-motion branch: short crossfade directly to card.
    if (prefersReduced) {
      onUnsealStart?.();
      finishReveal(false);
      return;
    }

    // 2. Fallback to standard EnvelopeScene if no scene data or assets failed.
    if (!hasScene || !revealScene || assetStatusRef.current === "failed") {
      setUsingFallback(true);
      onUnsealStart?.();
      finishReveal(false);
      return;
    }

    // 3. Start 5-beat theatrical sequence synchronously inside the tap gesture.
    onUnsealStart?.();
    startSfxFromGesture();

    const beats = revealScene.beatDurationsMs;
    updateBeat("close-up");

    const tBreak = window.setTimeout(() => {
      updateBeat("break");
    }, beats.closeUp);

    const tCrossing = window.setTimeout(() => {
      // If layers still haven't loaded by Crossing, gracefully fall back rather than stalling.
      if (assetStatusRef.current !== "ready") {
        setUsingFallback(true);
        finishReveal(false);
        return;
      }
      updateBeat("crossing");
    }, beats.closeUp + beats.break);

    const tEstablishing = window.setTimeout(() => {
      if (completedRef.current) return;
      updateBeat("establishing");
    }, beats.closeUp + beats.break + beats.crossing);

    const tLanding = window.setTimeout(() => {
      if (completedRef.current) return;
      // Trigger reveal completion at Beat 5 (Landing) so the host page switches to its
      // final layout BEFORE the postcard springs in — eliminating any post-landing jump.
      completedRef.current = true;
      stopSfx();
      updateBeat("landing");
      onRevealComplete();
    }, beats.closeUp + beats.break + beats.crossing + beats.establishing);

    const tDone = window.setTimeout(() => {
      updateBeat("revealed");
    }, beats.closeUp + beats.break + beats.crossing + beats.establishing + beats.landing);

    timersRef.current = [tBreak, tCrossing, tEstablishing, tLanding, tDone];
  }, [
    beat,
    prefersReduced,
    hasScene,
    revealScene,
    onUnsealStart,
    startSfxFromGesture,
    updateBeat,
    finishReveal,
  ]);

  // If no theatrical scene is configured or we fell back, delegate directly to EnvelopeScene.
  if (!hasScene || !revealScene || usingFallback || assetStatus === "failed") {
    return (
      <div
        data-theatrical-reveal="fallback"
        data-scene-asset-status={assetStatus}
      >
        <EnvelopeScene
          envelope={envelope}
          motionMood={motionMood}
          themeWorldSlug={themeWorldSlug}
          accentColor={accentColor}
          cardBg={cardBg}
          ambientEffect={ambientEffect}
          isDark={isDark}
          recipientLabel={recipientLabel}
          senderLabel={senderLabel}
          isUnsealed={isUnsealed}
          onUnseal={handleFallbackUnseal}
        >
          {children}
        </EnvelopeScene>
      </div>
    );
  }

  // Explicit reduced-motion crossfade branch (does not rely solely on MotionConfig).
  if (prefersReduced) {
    return (
      <div
        data-theatrical-reveal="reduced-crossfade"
        data-reduced-motion="true"
      >
        <AnimatePresence mode="wait">
          {!isUnsealed ? (
            <motion.div
              key="reduced-sealed"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <EnvelopeScene
                envelope={envelope}
                motionMood={motionMood}
                themeWorldSlug={themeWorldSlug}
                accentColor={accentColor}
                cardBg={cardBg}
                ambientEffect={ambientEffect}
                isDark={isDark}
                recipientLabel={recipientLabel}
                senderLabel={senderLabel}
                isUnsealed={false}
                onUnseal={handleSealActivate}
              >
                {children}
              </EnvelopeScene>
            </motion.div>
          ) : (
            <motion.div
              key="reduced-revealed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.24 }}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const isStageActive =
    beat === "close-up" ||
    beat === "break" ||
    beat === "crossing" ||
    beat === "establishing" ||
    beat === "landing";

  const showWorldBackdrop =
    beat === "crossing" ||
    beat === "establishing" ||
    beat === "landing" ||
    beat === "revealed";

  const showEstablishedLayers =
    beat === "establishing" || beat === "landing" || beat === "revealed";

  const backdropColor =
    revealScene.backdropColor || (isDark ? "#0b0c12" : "#1d1814");
  const leakColor = revealScene.leakColor || accentColor || envelope.sealBg;
  const portalZoom =
    revealScene.portalZoomScale ?? getDefaultPortalZoom(revealScene.cameraMove);
  const sealBreakTarget = getSealBreakTarget(revealScene.breakEffect);

  const envelopeInk = getAccessibleInk(envelope.flapBg, "#fcf9f2", "#29221d");
  const posClass = contained ? "absolute inset-0" : "fixed inset-0";

  return (
    <div
      data-theatrical-reveal="active"
      data-reveal-beat={beat}
      data-scene-asset-status={assetStatus}
      className={contained ? "relative min-h-[420px] w-full overflow-hidden rounded-xl" : "relative"}
    >
      {/* Hidden optional reveal SFX element, started only from the wax-seal tap gesture */}
      {revealScene.sfxAudioUrl && (
        <audio
          ref={sfxAudioRef}
          src={revealScene.sfxAudioUrl}
          preload="none"
          aria-hidden="true"
        />
      )}

      {/* Persistent Atmospheric World Backdrop (fades in at Beat 3 Crossing, persists behind landed postcard) */}
      <AnimatePresence>
        {showWorldBackdrop && (
          <motion.div
            key="theatrical-world-backdrop"
            aria-hidden="true"
            data-testid="theatrical-world-backdrop"
            data-world-settled={beat === "revealed" ? "true" : "false"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: LANDING_EASE }}
            className={`${posClass} pointer-events-none overflow-hidden ${
              beat === "crossing" || beat === "establishing" ? "z-30" : "z-[1]"
            }`}
            style={{ backgroundColor: backdropColor }}
          >
            {sortedLayers.map((layer, idx) => {
              const isBaseBackdrop = idx === 0 && layer.depth === 0;
              const entry = getLayerEntryOffset(layer, isBaseBackdrop);
              const cam = getCameraTransform(
                revealScene.cameraMove,
                beat,
                layer.depth
              );
              const isStaggered =
                revealScene.signatureMoment === "staggered-glow";
              const staggerOrder = layer.staggerOrder ?? idx;
              // Enforces <= 2.38 transitions/sec (strictly < 3 flashes/sec).
              const delaySec = isBaseBackdrop
                ? 0
                : isStaggered
                  ? staggerOrder * MIN_SAFE_STAGGER_SEC
                  : idx * 0.22;

              const shouldRevealLayer = isBaseBackdrop || showEstablishedLayers;
              const targetOpacity = shouldRevealLayer
                ? (layer.opacity ?? 1)
                : 0;
              const isPositioned =
                layer.xPct !== undefined ||
                layer.yPct !== undefined ||
                layer.widthPct !== undefined;
              const initialScale = isBaseBackdrop
                ? Math.max(1.12, layer.entryScale ?? 1.12)
                : (layer.entryScale ?? 0.94);
              const objectPosClass =
                layer.enterFrom === "bottom"
                  ? "object-bottom"
                  : layer.enterFrom === "top"
                    ? "object-top"
                    : "object-center";

              return (
                <motion.div
                  key={layer.id}
                  data-testid={`scene-layer-${layer.id}`}
                  initial={{
                    opacity: 0,
                    x: entry.x,
                    y: entry.y,
                    scale: initialScale,
                    rotate: layer.entryRotateDeg ?? 0,
                    skewX: layer.entrySkewXDeg ?? 0,
                  }}
                  animate={{
                    opacity: targetOpacity,
                    x: shouldRevealLayer
                      ? revealScene.signatureMoment === "wipe-across" &&
                        idx === sortedLayers.length - 1 &&
                        beat === "establishing"
                        ? "14%"
                        : cam.x
                      : entry.x,
                    y: shouldRevealLayer
                      ? revealScene.signatureMoment === "single-drift" &&
                        idx === sortedLayers.length - 1 &&
                        beat === "establishing"
                        ? "10%"
                        : cam.y
                      : entry.y,
                    scale: shouldRevealLayer ? cam.scale : initialScale,
                    rotate: shouldRevealLayer ? 0 : (layer.entryRotateDeg ?? 0),
                    skewX: shouldRevealLayer ? 0 : (layer.entrySkewXDeg ?? 0),
                  }}
                  transition={{
                    duration: isStaggered ? 0.48 : 0.95,
                    delay: beat === "revealed" ? 0 : delaySec,
                    ease: LAYER_EASE,
                  }}
                  className={
                    isPositioned
                      ? "absolute flex items-center justify-center"
                      : "absolute inset-0 flex items-center justify-center"
                  }
                  style={{
                    zIndex: 10 + layer.depth,
                    ...(isPositioned
                      ? {
                          left: `${layer.xPct ?? 50}%`,
                          top: `${layer.yPct ?? 50}%`,
                          width: `${layer.widthPct ?? 40}%`,
                          transform: "translate(-50%, -50%)",
                        }
                      : {}),
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={layer.imageUrl}
                    alt=""
                    className={
                      layer.fit === "contain" || isPositioned
                        ? "h-auto max-h-full w-full object-contain"
                        : `h-full w-full object-cover ${objectPosClass}`
                    }
                  />
                </motion.div>
              );
            })}

            {/* Soft atmospheric readability scrim once the card lands & settles */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{
                opacity:
                  beat === "revealed" ? 0.56 : beat === "landing" ? 0.24 : 0,
              }}
              transition={{ duration: 0.65, ease: LANDING_EASE }}
              className="pointer-events-none absolute inset-0 z-30"
              style={{
                background: `linear-gradient(to bottom, transparent 0%, ${backdropColor}40 52%, ${backdropColor}d9 100%), radial-gradient(ellipse 90% 80% at 50% 38%, transparent 0%, ${backdropColor} 100%)`,
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sealed envelope (Beat 0) or landed/revealed postcard (Beat 5 Landing -> Revealed) */}
      {beat === "sealed" ? (
        <div className="relative z-20">
          <EnvelopeScene
            envelope={envelope}
            motionMood={motionMood}
            themeWorldSlug={themeWorldSlug}
            accentColor={accentColor}
            cardBg={cardBg}
            ambientEffect={ambientEffect}
            isDark={isDark}
            recipientLabel={recipientLabel}
            senderLabel={senderLabel}
            isUnsealed={false}
            onUnseal={handleSealActivate}
          >
            {children}
          </EnvelopeScene>
        </div>
      ) : beat === "landing" || beat === "revealed" ? (
        <motion.div
          key="theatrical-landed-card"
          initial={{ opacity: 0, scale: 0.36, y: 110 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={CARD_SPRING}
          className="relative z-20"
        >
          {children}
        </motion.div>
      ) : null}

      {/* Active 5-Beat Theatrical Stage Overlay (Envelope Close-up -> Break -> Portal Crossing + Skip) */}
      <AnimatePresence>
        {isStageActive && (
          <motion.div
            key="theatrical-stage"
            role="dialog"
            aria-modal="true"
            aria-label={revealScene.direction}
            data-testid="theatrical-stage"
            data-beat={beat}
            data-camera-move={revealScene.cameraMove}
            data-break-effect={revealScene.breakEffect}
            data-signature-moment={revealScene.signatureMoment}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: LANDING_EASE }}
            className={`${posClass} z-40 flex items-center justify-center overflow-hidden ${
              beat === "landing" ? "pointer-events-none" : ""
            }`}
          >
            {/* Stage dim backdrop during Beat 1 & 2 before the World fades in at Beat 3 */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0.65 }}
              animate={{
                opacity:
                  beat === "close-up" || beat === "break" ? 0.88 : 0,
              }}
              transition={{ duration: 0.55, ease: LANDING_EASE }}
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: backdropColor }}
            />

            {/* Always-visible, keyboard-accessible Skip control from Beat 1 through Beat 4 */}
            {beat !== "landing" && (
              <button
                type="button"
                onClick={handleSkip}
                aria-label="Skip reveal animation"
                className={`${
                  contained ? "absolute right-3 top-3" : "fixed right-4 top-[max(1rem,env(safe-area-inset-top))]"
                } z-50 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/30 bg-black/65 px-4 py-2 text-xs font-medium text-white backdrop-blur-xs transition-opacity hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer`}
              >
                <span>Skip</span>
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {/* Real Stationery Envelope Portal: matches EnvelopeScene dimensions to prevent Beat 0 -> 1 snap */}
            {(beat === "close-up" ||
              beat === "break" ||
              beat === "crossing") && (
              <motion.div
                aria-hidden="true"
                data-testid="theatrical-envelope-portal"
                initial={{ scale: 1, opacity: 1 }}
                animate={
                  beat === "close-up"
                    ? { scale: 1.18, opacity: 1 }
                    : beat === "break"
                      ? { scale: 1.28, opacity: 1 }
                      : { scale: portalZoom, opacity: 0 }
                }
                transition={
                  beat === "crossing"
                    ? { duration: 0.85, ease: PORTAL_EASE }
                    : { duration: 0.55, ease: LANDING_EASE }
                }
                style={{
                  perspective: 1200,
                  transformOrigin: "50% 42%",
                }}
                className="relative mx-auto w-[min(36rem,calc(100vw-2rem))] aspect-[5/3] min-h-[200px] sm:min-h-[344px]"
              >
                {/* Envelope Pocket Body */}
                <div
                  className="relative h-full w-full overflow-hidden rounded-[14px] border shadow-2xl"
                  style={{
                    backgroundColor: envelope.bodyBg,
                    borderColor: envelope.borderColor,
                  }}
                >
                  {/* Interior liner revealed as the flap opens */}
                  <div
                    className="absolute inset-x-0 top-0 h-[68%]"
                    style={
                      envelope.linerImageUrl
                        ? {
                            backgroundImage: `url("${envelope.linerImageUrl}")`,
                            backgroundSize: "cover",
                            backgroundPosition: "center",
                          }
                        : { backgroundColor: envelope.flapBg }
                    }
                  />

                  {/* World light/weather leak blooming out from inside the opened envelope */}
                  <motion.div
                    initial={{ scale: 0.35, opacity: 0 }}
                    animate={
                      beat === "break" || beat === "crossing"
                        ? { scale: 2.8, opacity: 0.92 }
                        : { scale: 0.35, opacity: 0 }
                    }
                    transition={{ duration: 0.6, ease: LANDING_EASE }}
                    className="pointer-events-none absolute left-1/2 top-[44%] h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      background: `radial-gradient(circle, ${leakColor} 0%, transparent 70%)`,
                      boxShadow: `0 0 64px 32px ${leakColor}`,
                    }}
                  />
                </div>

                {/* 3D Hinged Pointed V-Flap */}
                <motion.div
                  initial={{ rotateX: 0 }}
                  animate={{
                    rotateX:
                      beat === "break" || beat === "crossing" ? 175 : 0,
                  }}
                  transition={{ duration: 0.65, ease: LANDING_EASE }}
                  style={{
                    transformOrigin: "top center",
                    clipPath: "polygon(0 0, 100% 0, 100% 16%, 50% 98%, 0 16%)",
                    backgroundColor: envelope.flapBg,
                    color: envelopeInk,
                  }}
                  className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-[60%] flex-col items-center justify-start rounded-t-[14px] pt-4 sm:pt-9 px-4 sm:px-6 text-center shadow-md"
                >
                  {senderLabel && (
                    <p className="line-clamp-1 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] opacity-85">
                      From {senderLabel}
                    </p>
                  )}
                  {recipientLabel && (
                    <p className="mt-0.5 sm:mt-1.5 line-clamp-1 font-serif text-base sm:text-2xl leading-snug">
                      For {recipientLabel}
                    </p>
                  )}
                </motion.div>

                {/* Wax Seal Medallion at V-Flap Apex */}
                <motion.div
                  initial={{ scale: 1, rotate: 0, x: 0, y: 0, opacity: 1 }}
                  animate={
                    beat === "break" || beat === "crossing"
                      ? sealBreakTarget
                      : { scale: 1.04, rotate: 0, x: 0, y: 0, opacity: 1 }
                  }
                  transition={{ duration: 0.5, ease: LANDING_EASE }}
                  className="pointer-events-none absolute left-1/2 top-[60%] z-20 flex h-16 w-16 sm:h-[72px] sm:w-[72px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 border-double shadow-xl"
                  style={{
                    backgroundColor: envelope.sealBg,
                    borderColor: envelope.borderColor,
                    color: envelope.sealText,
                  }}
                >
                  {envelope.waxSealIconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={envelope.waxSealIconUrl}
                      alt=""
                      className="h-9 w-9 sm:h-11 sm:w-11 object-contain"
                    />
                  ) : (
                    <span className="font-serif text-[10px] uppercase tracking-[0.18em]">
                      OPEN
                    </span>
                  )}
                </motion.div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
