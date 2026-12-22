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
import type {
  AmbientEffectConfig,
  EnvelopeConfig,
  MotionMood,
  RevealCameraMove,
  RevealSceneConfig,
  RevealSceneLayer,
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
  onUnsealStart?: () => void;
  onRevealComplete: () => void;
  onSkip?: () => void;
  children: ReactNode;
}

/**
 * Minimum stagger interval (seconds) for staggered-glow / neon-ignite so
 * luminance state changes stay strictly below 3 flashes/second (max ~2.38/s).
 */
export const MIN_SAFE_STAGGER_SEC = 0.42;

function getLayerEntryOffset(layer: RevealSceneLayer): { x: string; y: string } {
  switch (layer.enterFrom) {
    case "left":
      return { x: "-10%", y: "0%" };
    case "right":
      return { x: "10%", y: "0%" };
    case "top":
      return { x: "0%", y: "-10%" };
    case "bottom":
      return { x: "0%", y: "10%" };
    default:
      return { x: "0%", y: "0%" };
  }
}

function getCameraTransform(
  cameraMove: RevealCameraMove,
  beat: TheatricalBeat,
  depth: number
): { scale: number; x: string; y: string } {
  const parallax = 1 + depth * 0.25;
  if (beat === "landing") {
    return { scale: 1, x: "0%", y: "0%" };
  }
  switch (cameraMove) {
    case "push-through":
      return {
        scale: beat === "establishing" ? 1 + 0.08 * parallax : 1.04,
        x: "0%",
        y: "0%",
      };
    case "push-then-pan":
      return {
        scale: beat === "establishing" ? 1 + 0.05 * parallax : 1.06,
        x: beat === "establishing" ? `${-3 * parallax}%` : "0%",
        y: "0%",
      };
    case "pan-horizontal":
      return {
        scale: 1.04,
        x: beat === "establishing" ? `${-4 * parallax}%` : `${2 * parallax}%`,
        y: "0%",
      };
    case "forward-glide":
      return {
        scale: beat === "establishing" ? 1 + 0.1 * parallax : 1.02,
        x: "0%",
        y: beat === "establishing" ? `${-1.5 * parallax}%` : "0%",
      };
    case "still-drift":
    default:
      return {
        scale: 1 + 0.02 * parallax,
        x: "0%",
        y: beat === "establishing" ? `${1 * parallax}%` : "0%",
      };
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
  onUnsealStart,
  onRevealComplete,
  onSkip,
  children,
}: TheatricalRevealSceneProps) {
  const prefersReduced = useReducedMotion();
  const [beat, setBeat] = useState<TheatricalBeat>(
    isUnsealed ? "revealed" : "sealed"
  );
  const [assetStatus, setAssetStatus] = useState<SceneAssetStatus>("idle");
  const [usingFallback, setUsingFallback] = useState(false);

  const timersRef = useRef<number[]>([]);
  const sfxAudioRef = useRef<HTMLAudioElement | null>(null);
  const assetStatusRef = useRef<SceneAssetStatus>("idle");
  const completedRef = useRef(isUnsealed);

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
      setBeat("revealed");
      if (wasSkipped) {
        onSkip?.();
      }
      onRevealComplete();
    },
    [clearTimers, stopSfx, onSkip, onRevealComplete]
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
    setBeat("close-up");

    const tBreak = window.setTimeout(() => {
      setBeat("break");
    }, beats.closeUp);

    const tCrossing = window.setTimeout(() => {
      // If layers still haven't loaded by Crossing, gracefully fall back rather than stalling.
      if (assetStatusRef.current !== "ready") {
        setUsingFallback(true);
        finishReveal(false);
        return;
      }
      setBeat("crossing");
    }, beats.closeUp + beats.break);

    const tEstablishing = window.setTimeout(() => {
      if (completedRef.current) return;
      setBeat("establishing");
    }, beats.closeUp + beats.break + beats.crossing);

    const tLanding = window.setTimeout(() => {
      if (completedRef.current) return;
      setBeat("landing");
    }, beats.closeUp + beats.break + beats.crossing + beats.establishing);

    const tDone = window.setTimeout(() => {
      finishReveal(false);
    }, beats.closeUp + beats.break + beats.crossing + beats.establishing + beats.landing);

    timersRef.current = [tBreak, tCrossing, tEstablishing, tLanding, tDone];
  }, [
    beat,
    prefersReduced,
    hasScene,
    revealScene,
    onUnsealStart,
    startSfxFromGesture,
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

  const backdropColor = revealScene.backdropColor || (isDark ? "#0b0c12" : "#1d1814");
  const leakColor = revealScene.leakColor || accentColor || envelope.sealBg;

  return (
    <div
      data-theatrical-reveal="active"
      data-reveal-beat={beat}
      data-scene-asset-status={assetStatus}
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

      {/* Sealed envelope (before tap) or revealed postcard (after Landing / Skip) */}
      {beat === "sealed" ? (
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
      ) : beat === "revealed" ? (
        <motion.div
          key="theatrical-landed-card"
          initial={{ opacity: 0, scale: 0.96, y: 14 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.42, ease: LANDING_EASE }}
        >
          {children}
        </motion.div>
      ) : null}

      {/* Full-viewport 5-beat theatrical stage (transform + opacity only) */}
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
            initial={{ opacity: 0 }}
            animate={{ opacity: beat === "landing" ? 0.15 : 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: LANDING_EASE }}
            className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
            style={{ backgroundColor: backdropColor }}
          >
            {/* Always-visible, keyboard-accessible Skip control from Beat 1 */}
            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip reveal animation"
              className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-50 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/30 bg-black/65 px-4 py-2 text-xs font-medium text-white backdrop-blur-xs transition-opacity hover:bg-black/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer"
            >
              <span>Skip</span>
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {/* Beat 1 & 2: Close-up push-in on seal + world light/weather leak */}
            {(beat === "close-up" || beat === "break" || beat === "crossing") && (
              <motion.div
                aria-hidden="true"
                initial={{ scale: 1, opacity: 1 }}
                animate={
                  beat === "close-up"
                    ? { scale: 1.18, opacity: 1 }
                    : beat === "break"
                      ? { scale: 1.28, opacity: 0.9 }
                      : { scale: 1.55, opacity: 0 }
                }
                transition={{ duration: 0.55, ease: LANDING_EASE }}
                className="relative flex items-center justify-center"
              >
                {/* World light/weather leak emerging on Break */}
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={
                    beat === "break" || beat === "crossing"
                      ? { scale: 2.2, opacity: 0.72 }
                      : { scale: 0.6, opacity: 0 }
                  }
                  transition={{ duration: 0.55, ease: LANDING_EASE }}
                  className="pointer-events-none absolute h-52 w-52 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${leakColor} 0%, transparent 70%)`,
                  }}
                />

                {/* Wax seal close-up medallion */}
                <motion.div
                  animate={
                    beat === "break"
                      ? {
                          scale:
                            revealScene.breakEffect === "paw-swat"
                              ? [1, 1.08, 0.92]
                              : 1.12,
                          rotate:
                            revealScene.breakEffect === "paw-swat" ? 14 : 0,
                          opacity: 0.4,
                        }
                      : { scale: 1, rotate: 0, opacity: 1 }
                  }
                  transition={{ duration: 0.45, ease: LANDING_EASE }}
                  className="relative flex h-24 w-24 items-center justify-center rounded-full shadow-2xl"
                  style={{
                    backgroundColor: envelope.sealBg,
                    color: envelope.sealText,
                  }}
                >
                  {envelope.waxSealIconUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={envelope.waxSealIconUrl}
                      alt=""
                      className="h-12 w-12 object-contain"
                    />
                  ) : (
                    <span className="font-serif text-xs uppercase tracking-[0.2em]">
                      OPEN
                    </span>
                  )}
                </motion.div>
              </motion.div>
            )}

            {/* Beat 3, 4 & 5: Crossing into world → Establishing 1-4 parallax layers → Landing */}
            {(beat === "crossing" ||
              beat === "establishing" ||
              beat === "landing") && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {sortedLayers.map((layer, idx) => {
                  const entry = getLayerEntryOffset(layer);
                  const cam = getCameraTransform(
                    revealScene.cameraMove,
                    beat,
                    layer.depth
                  );
                  const isStaggered =
                    revealScene.signatureMoment === "staggered-glow";
                  const staggerOrder = layer.staggerOrder ?? idx;
                  // Enforces <= 2.38 transitions/sec (strictly < 3 flashes/sec).
                  const delaySec = isStaggered
                    ? staggerOrder * MIN_SAFE_STAGGER_SEC
                    : idx * 0.14;
                  const targetOpacity =
                    beat === "landing" ? 0 : (layer.opacity ?? 1);

                  return (
                    <motion.div
                      key={layer.id}
                      data-testid={`scene-layer-${layer.id}`}
                      initial={{
                        opacity: 0,
                        x: entry.x,
                        y: entry.y,
                        scale: 0.96,
                      }}
                      animate={{
                        opacity: targetOpacity,
                        x:
                          revealScene.signatureMoment === "wipe-across" &&
                          idx === sortedLayers.length - 1 &&
                          beat === "establishing"
                            ? "12%"
                            : cam.x,
                        y:
                          revealScene.signatureMoment === "single-drift" &&
                          idx === sortedLayers.length - 1 &&
                          beat === "establishing"
                            ? "10%"
                            : cam.y,
                        scale: cam.scale,
                      }}
                      transition={{
                        duration: isStaggered ? 0.42 : 0.72,
                        delay: beat === "landing" ? 0 : delaySec,
                        ease: LANDING_EASE,
                      }}
                      className="absolute inset-0 flex items-center justify-center"
                      style={{ zIndex: 10 + layer.depth }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={layer.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
