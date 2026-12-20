"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { LivingPhotoMode } from "@/lib/api";

interface LivingPhotoFrameProps {
  photoUrl?: string;
  alt: string;
  className: string;
  livingPhotoMode?: LivingPhotoMode;
  videoUrl?: string;
  /** True when the postcard is unsealed and showing its front face. */
  isActive?: boolean;
  accentColor?: string;
}

export function LivingPhotoFrame({
  photoUrl = "",
  alt,
  className,
  livingPhotoMode = "",
  videoUrl,
  isActive = true,
  accentColor = "#8b6b4a",
}: LivingPhotoFrameProps) {
  const prefersReduced = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [userPaused, setUserPaused] = useState<boolean>(() =>
    Boolean(prefersReduced)
  );
  const [hasError, setHasError] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);

  // Sync initial pause when reduced-motion preference turns on
  useEffect(() => {
    if (prefersReduced) {
      setUserPaused(true);
    }
  }, [prefersReduced]);

  // Reset error & ready state if the source URL changes (e.g. admin preview)
  useEffect(() => {
    setHasError(false);
    setVideoReady(false);
    setHasPlayed(false);
  }, [videoUrl, livingPhotoMode]);

  const isVideoMode =
    livingPhotoMode === "video" && Boolean(videoUrl) && !hasError;
  const isFallbackMode = livingPhotoMode === "fallback" && Boolean(photoUrl);
  const isAnimated = isVideoMode || isFallbackMode;
  const shouldPlay = isAnimated && isActive && !userPaused;

  useEffect(() => {
    const el = videoRef.current;
    if (!isVideoMode || !el) return;

    // React does not always reflect the muted attribute before first autoplay in Safari/Chrome
    el.muted = true;
    if (el.readyState >= 2) {
      setVideoReady(true);
    }

    if (shouldPlay) {
      const playResult = el.play?.();
      if (playResult && typeof playResult.then === "function") {
        playResult
          .then(() => {
            setVideoReady(true);
            setHasPlayed(true);
          })
          .catch(() => {
            // Autoplay blocked (e.g. Low Power Mode): keep crisp poster and let user tap Play
            setUserPaused(true);
          });
      } else {
        setHasPlayed(true);
      }
    } else {
      el.pause?.();
    }
  }, [isVideoMode, shouldPlay]);

  if (!isAnimated) {
    if (!photoUrl) return null;
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={photoUrl}
        alt={alt}
        className={`${className} w-full object-cover object-center`}
      />
    );
  }

  const showVideoLayer = !photoUrl || (videoReady && (shouldPlay || hasPlayed));

  return (
    <div
      className={`relative overflow-hidden ${className} w-full`}
      data-living-photo-mode={isVideoMode ? "video" : "fallback"}
      data-living-photo-playing={shouldPlay ? "true" : "false"}
    >
      {isFallbackMode ? (
        <motion.img
          src={photoUrl}
          alt={alt}
          className="h-full w-full object-cover object-center will-change-transform"
          animate={
            shouldPlay
              ? {
                  scale: [1, 1.06, 1],
                  x: ["0%", "-1.5%", "1%", "0%"],
                }
              : { scale: 1, x: "0%" }
          }
          transition={
            shouldPlay
              ? {
                  duration: 14,
                  ease: "easeInOut",
                  repeat: Infinity,
                }
              : { duration: 0.4, ease: "easeOut" }
          }
        />
      ) : (
        <>
          {/* Underlying original photo poster prevents any black flash and acts as seamless fallback */}
          {photoUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={photoUrl}
              alt={alt}
              className="h-full w-full object-cover object-center"
            />
          )}
          <video
            ref={videoRef}
            src={videoUrl}
            poster={photoUrl || undefined}
            autoPlay={shouldPlay}
            muted
            loop
            playsInline
            preload="auto"
            aria-label={!photoUrl ? alt : undefined}
            aria-hidden={photoUrl ? "true" : undefined}
            onLoadedData={() => setVideoReady(true)}
            onCanPlay={() => setVideoReady(true)}
            onPlaying={() => {
              setVideoReady(true);
              setHasPlayed(true);
            }}
            onError={() => setHasError(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300"
            style={{ opacity: showVideoLayer ? 1 : 0 }}
          />
        </>
      )}

      {/* Subtle AI disclosure only for AI-animated video */}
      {isVideoMode && (
        <span
          className="pointer-events-none absolute bottom-2 left-2 z-10 select-none rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white/90 backdrop-blur-xs"
          data-testid="living-photo-ai-badge"
        >
          Animated with AI
        </span>
      )}

      {/* WCAG 2.2.2 keyboard-accessible Pause/Play control (44x44px hit area) isolated from card flip */}
      <button
        type="button"
        tabIndex={isActive ? 0 : -1}
        aria-label={shouldPlay ? "Pause living photo" : "Play living photo"}
        aria-pressed={shouldPlay}
        onClick={(e) => {
          e.stopPropagation();
          setUserPaused((prev) => !prev);
        }}
        className="absolute bottom-0.5 right-0.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ outlineColor: accentColor }}
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white shadow-sm backdrop-blur-xs transition-transform hover:scale-105 active:scale-95">
          {shouldPlay ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play
              className="h-3.5 w-3.5 translate-x-[0.5px]"
              aria-hidden="true"
            />
          )}
        </span>
      </button>
    </div>
  );
}
