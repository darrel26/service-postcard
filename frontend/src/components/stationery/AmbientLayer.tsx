"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { LANDING_EASE } from "@/lib/motion-presets";
import type { AmbientEffectConfig } from "@/lib/themes";

interface AmbientLayerProps {
  effect?: AmbientEffectConfig | null;
  contained?: boolean;
  /** Gently swells ambient intensity when the envelope is unsealed */
  boosted?: boolean;
}

// Deterministic pseudo-random sequence so SSR and CSR render identically.
function seededValue(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function AmbientLayer({
  effect,
  contained = false,
  boosted = true,
}: AmbientLayerProps) {
  const prefersReduced = useReducedMotion();
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncVisibility = () => setIsVisible(!document.hidden);
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  const count = Math.min(32, Math.max(8, effect?.count ?? 18));
  const spriteUrl = effect?.spriteUrl;

  const stars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        leftPct: seededValue(i, 1) * 96 + 2,
        topPct: seededValue(i, 2) * 92 + 4,
        size: 2 + seededValue(i, 3) * 4,
        duration: 2.2 + seededValue(i, 4) * 3,
        delay: seededValue(i, 5) * 3,
      })),
    [count]
  );

  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        leftPct: seededValue(i, 10) * 96 + 2,
        driftX: (seededValue(i, 11) - 0.5) * 48,
        size: spriteUrl
          ? 14 + seededValue(i, 12) * 12
          : 5 + seededValue(i, 12) * 7,
        duration: 6 + seededValue(i, 13) * 6,
        delay: seededValue(i, 14) * 5,
        rotate: (seededValue(i, 15) - 0.5) * 180,
      })),
    [count, spriteUrl]
  );

  if (prefersReduced || !isVisible || !effect || effect.kind === "none") {
    return null;
  }

  const positionClass = contained ? "absolute inset-0" : "fixed inset-0";
  const color = effect.color || "#ffffff";

  if (effect.kind === "soft-glow") {
    const intensity = Math.min(0.65, Math.max(0.12, effect.intensity ?? 0.3));
    return (
      <motion.div
        aria-hidden="true"
        data-ambient-effect="soft-glow"
        data-ambient-contained={contained ? "true" : "false"}
        data-ambient-boosted={boosted ? "true" : "false"}
        animate={{ opacity: boosted ? 1 : 0.48 }}
        transition={{ duration: 0.9, ease: LANDING_EASE }}
        className={`pointer-events-none ${positionClass} z-0 overflow-hidden [contain:layout_paint]`}
      >
        <motion.div
          animate={{ opacity: [intensity * 0.7, intensity, intensity * 0.7], scale: [1, 1.06, 1] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-24 left-1/4 h-96 w-96 rounded-full blur-3xl"
          style={{ backgroundColor: color }}
        />
        <motion.div
          animate={{ opacity: [intensity, intensity * 0.6, intensity], scale: [1.05, 1, 1.05] }}
          transition={{ duration: 7.5, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -bottom-24 right-1/4 h-96 w-96 rounded-full blur-3xl"
          style={{ backgroundColor: color }}
        />
      </motion.div>
    );
  }

  if (effect.kind === "twinkling-field") {
    return (
      <motion.div
        aria-hidden="true"
        data-ambient-effect="twinkling-field"
        data-ambient-contained={contained ? "true" : "false"}
        data-ambient-boosted={boosted ? "true" : "false"}
        animate={{ opacity: boosted ? 1 : 0.5 }}
        transition={{ duration: 0.9, ease: LANDING_EASE }}
        className={`pointer-events-none ${positionClass} z-0 overflow-hidden [contain:layout_paint]`}
      >
        {stars.map((s) => (
          <motion.span
            key={s.id}
            animate={{ opacity: [0.15, 0.95, 0.15], scale: [0.85, 1.25, 0.85] }}
            transition={{
              duration: s.duration,
              delay: s.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="absolute rounded-full"
            style={{
              left: `${s.leftPct}%`,
              top: `${s.topPct}%`,
              width: s.size,
              height: s.size,
              backgroundColor: color,
              boxShadow: `0 0 ${s.size * 2}px ${color}`,
            }}
          />
        ))}
      </motion.div>
    );
  }

  // falling-particles (snow, sakura petals, hearts, optional spriteUrl)
  return (
    <motion.div
      aria-hidden="true"
      data-ambient-effect="falling-particles"
      data-ambient-contained={contained ? "true" : "false"}
      data-ambient-boosted={boosted ? "true" : "false"}
      animate={{ opacity: boosted ? 1 : 0.45 }}
      transition={{ duration: 0.9, ease: LANDING_EASE }}
      className={`pointer-events-none ${positionClass} z-0 overflow-hidden [contain:layout_paint]`}
    >
      {particles.map((p) => (
        <motion.div
          key={p.id}
          initial={{ y: -32, x: 0, opacity: 0, rotate: 0 }}
          animate={{
            y: contained ? ["0px", "640px"] : ["0vh", "105vh"],
            x: [0, p.driftX, 0],
            opacity: [0, 0.85, 0.85, 0],
            rotate: [0, p.rotate],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: "linear",
          }}
          className="absolute -top-6"
          style={{ left: `${p.leftPct}%` }}
        >
          {effect.spriteUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={effect.spriteUrl}
              alt=""
              style={{ width: p.size, height: p.size }}
              className="object-contain"
            />
          ) : (
            <span
              className="block rounded-full"
              style={{
                width: p.size,
                height: p.size,
                backgroundColor: color,
              }}
            />
          )}
        </motion.div>
      ))}
    </motion.div>
  );
}
