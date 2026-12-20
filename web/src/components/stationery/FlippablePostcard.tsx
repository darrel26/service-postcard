"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { getMoodSprings } from "@/lib/motion-presets";
import type { MotionMood } from "@/lib/themes";

export const CANONICAL_POSTCARD_WIDTH = 640;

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
  const outerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [stageHeight, setStageHeight] = useState<number | null>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const stage = stageRef.current;
    if (!outer || !stage) return;

    const updateMetrics = () => {
      const availableWidth = outer.clientWidth;
      const nextScale =
        availableWidth > 0 && availableWidth < CANONICAL_POSTCARD_WIDTH
          ? availableWidth / CANONICAL_POSTCARD_WIDTH
          : 1;
      setScale(nextScale);
      if (nextScale < 1) {
        const measuredHeight = stage.offsetHeight;
        setStageHeight(measuredHeight > 0 ? measuredHeight * nextScale : null);
      } else {
        setStageHeight(null);
      }
    };

    updateMetrics();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateMetrics);
      return () => window.removeEventListener("resize", updateMetrics);
    }

    const observer = new ResizeObserver(updateMetrics);
    observer.observe(outer);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [prefersReduced, isFlipped]);

  const isScaled = scale < 1;

  if (prefersReduced) {
    return (
      <div
        ref={outerRef}
        className={`relative w-full ${className}`}
        style={isScaled && stageHeight !== null ? { height: stageHeight } : undefined}
        data-reduced-motion="true"
        data-postcard-scale={scale.toFixed(4)}
      >
        <div
          ref={stageRef}
          style={
            isScaled
              ? {
                  width: CANONICAL_POSTCARD_WIDTH,
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }
              : undefined
          }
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
      </div>
    );
  }

  return (
    <div
      ref={outerRef}
      className={`relative w-full ${className}`}
      style={isScaled && stageHeight !== null ? { height: stageHeight } : undefined}
      data-reduced-motion="false"
      data-postcard-scale={scale.toFixed(4)}
    >
      <div
        ref={stageRef}
        className={isScaled ? "" : "w-full"}
        style={{
          perspective: 1200,
          ...(isScaled
            ? {
                width: CANONICAL_POSTCARD_WIDTH,
                transform: `scale(${scale})`,
                transformOrigin: "top left",
              }
            : {}),
        }}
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
    </div>
  );
}
